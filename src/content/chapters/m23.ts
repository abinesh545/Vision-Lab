import type { Chapter } from '../types';

/** Markdown code fence, interpolated so String.raw bodies stay intact. */
const F = '```';
/** String.raw that also un-escapes \` so inline code renders as Markdown code. */
const md = (s: TemplateStringsArray, ...v: unknown[]) => String.raw(s, ...v).replace(/\\`/g, '`');

const chapter: Chapter = {
  id: 'm23',
  module: 23,
  title: 'Camera Software & Hardware Integration',
  description:
    'The full call path from a C# or Python application through SDK, GenTL producer, driver, host controller and camera firmware, and back with image buffers.',
  domain: 'Software & Algorithms',
  difficulty: 'Advanced',
  readingMinutes: 55,
  prerequisites: ['m17', 'm18', 'm19', 'm11'],
  related: ['m14', 'm15', 'm24', 'm25'],
  calculators: ['bandwidth', 'multi-camera-bandwidth', 'fps-interval', 'raw-size', 'disk-throughput'],
  simulators: ['bandwidth-pipeline', 'memory', 'usb'],
  summary: md`An industrial camera is a computer at the end of a cable. Your application never touches the photodiodes directly. It calls an **SDK**, and the SDK calls a **transport layer** (usually a GenICam **GenTL producer**). The producer talks to an **OS kernel driver**, which programs a **host controller** (xHCI for USB, a NIC for GigE). The host controller moves bytes over the **PHY** to the camera's **firmware/FPGA**. Images come back the other way. **DMA** writes them into **buffers that you announced in advance**, and an **event** or **callback** tells your code that a buffer is full.

Most real integration bugs live at the boundaries between these layers. Typical ones are leaked buffers, slow callbacks that starve the buffer queue, a wrong pixel format interpretation, a managed object pinned for too long, and a driver mismatch that silently falls back to a slower path. This chapter walks the stack bottom-up and then top-down along a single \`GetImage()\` call.`,
  sections: [
    {
      id: 'layer-model',
      title: 'The layered software stack',
      body: md`Every layer exists because it hides one kind of complexity from the layer above it.

| Layer | Runs where | Owns | Typical artefacts |
|---|---|---|---|
| Camera firmware / FPGA logic | Camera SoC/FPGA | Sensor timing, register map, packetisation | Firmware image, XML feature description |
| PHY + link | Camera & host silicon | Electrical signalling, encoding, CRC | USB 3.x / Ethernet PHY |
| Host controller | Host chipset/PCIe card | DMA into host RAM, transfer scheduling | xHCI controller, NIC |
| Kernel driver | OS kernel | Device access, DMA buffer mapping, interrupts | WinUSB / vendor USB3 Vision driver, GigE filter driver |
| Transport layer (GenTL producer) | User space DLL/.so (\`.cti\`) | Discovery, stream channels, buffer queues | \`*.cti\` file named by \`GENICAM_GENTL64_PATH\` |
| GenApi / feature layer | User space | Maps feature names (\`ExposureTime\`) to register addresses | Camera XML, GenApi runtime |
| Vendor SDK | User space native DLL | Convenience API, image conversion, events | e.g. Baumer neoAPI, Basler pylon, Teledyne Spinnaker |
| Managed wrapper / bindings | .NET CLR or CPython | Marshalling, object lifetime | \`*.NET.dll\`, Python wheel |
| Application | Your process | Threads, queues, processing, results | Your C#/Python code |

> [!PRINCIPLE]
> A layer should only depend on the contract of the layer directly below it. GenICam standardises two of these contracts: **GenTL** (the transport interface) and **GenApi + SFNC** (the feature naming). That is why one generic viewer can control cameras from many vendors.

**Debugging mental model:** when something fails, find the *lowest* layer that shows the symptom. If Windows Device Manager does not list the camera, the SDK is innocent. If the vendor viewer streams at full rate but your application drops frames, the problem is above the SDK.`,
    },
    {
      id: 'firmware',
      title: 'Camera firmware and the register map',
      body: md`**What it is.** Firmware is the code running on the camera's microcontroller or soft-core CPU, together with the FPGA/ASIC configuration. Together they drive the sensor (via SPI/I²C register writes and timing signals), run the ISP, packetise image data and implement the control protocol (GVCP for GigE Vision, the USB3 Vision control endpoint for USB).

**Why it exists.** The sensor itself only understands low-level register writes and precisely timed clocks. The firmware turns a high-level request such as "set exposure to 2000 µs" into sensor line-time counts, trigger logic and PLL settings.

**Input and output.** The input is control-channel read/write requests to *addresses* in the camera's register space. The output is sensor configuration, I/O line behaviour, and the image data stream.

The camera exposes a **register map**. The GenICam XML (downloaded from the device at connect time) describes it, for example:

${F}xml
<Float Name="ExposureTime">
  <pValue>ExposureTimeReg</pValue>
  <Unit>us</Unit>
</Float>
<IntReg Name="ExposureTimeReg">
  <Address>0x00012000</Address>
  <Length>4</Length>
  <AccessMode>RW</AccessMode>
</IntReg>
${F}

(The address is illustrative. Real addresses are vendor-specific and you should never hard-code them.)

> [!MISCONCEPTION]
> "Setting a feature is a function call on the camera." In reality it is a **register write message** that goes through the transport layer. It can fail, time out or be rejected (for example, writing \`Width\` while acquisition is running locks the payload size). Always check return codes and exceptions.

> [!TROUBLESHOOT]
> If the camera behaves oddly after a firmware update, re-download the XML (some SDKs cache it). Compare the firmware version with the vendor release notes. Factory-reset with \`UserSetSelector=Default\` and \`UserSetLoad\`.`,
    },
    {
      id: 'drivers',
      title: 'Kernel drivers: where bytes enter the OS',
      body: md`**What it is.** A driver is code that runs in kernel mode, binds to a hardware device and exposes it to user space safely.

**Why it is needed.** User-mode code may not program PCIe devices, handle interrupts or map physical memory. The driver mediates all of that.

**How it works internally (USB3 Vision example).**
1. On plug-in, the xHCI controller signals a port status change. The USB core enumerates the device (reads descriptors, assigns an address, selects a configuration).
2. The OS matches the device's class or VID/PID to a driver. USB3 Vision cameras expose a vendor-specific interface. Windows typically binds the vendor's driver or WinUSB, and Linux uses libusb/usbfs.
3. For streaming, the user-mode transport layer submits many **bulk IN transfer requests** in advance. Each one points to (part of) an image buffer.
4. The driver locks those pages in physical memory, builds xHCI **Transfer Descriptors/TRBs** and rings the controller's doorbell.
5. The xHCI controller performs **DMA**, writing payload bytes straight into your buffer without CPU copying. It raises an interrupt (often moderated or coalesced) on completion.
6. The driver completes the request, and the transport layer marks the buffer as filled.

**GigE Vision** works differently. Packets arrive at the NIC and normally go through the OS network stack (UDP). High-performance vendor **filter drivers** intercept GVSP packets early in the kernel and write payload directly into image buffers. This avoids socket copies and lowers CPU load significantly.

| Aspect | USB3 Vision | GigE Vision |
|---|---|---|
| Kernel component | USB driver (vendor/WinUSB/libusb) | NIC driver (+ optional vendor filter driver) |
| Data unit | Bulk transfers (up to 1024-byte packets at SuperSpeed, grouped in bursts) | UDP packets (1500 B or jumbo ~9000 B) |
| Reliability | Link-level retry + CRC in hardware | Software packet resend (GVSP resend requests) |
| Typical issues | Wrong controller/hub, power, cable, fallback to USB 2.0 | Jumbo frames disabled, receive buffers too small, firewall, interrupt moderation |

> [!TROUBLESHOOT]
> Driver checklist:
> (1) Is the device in Device Manager / \`lsusb\`?
> (2) Which driver is bound (vendor vs generic)?
> (3) Is the link SuperSpeed (USB view / \`lsusb -t\` shows 5000M)?
> (4) For GigE, are the filter driver, jumbo frames and receive descriptors enabled on the NIC?
> (5) Does the vendor viewer reach full frame rate?`,
    },
    {
      id: 'gentl',
      title: 'GenICam GenTL: the standard transport contract',
      body: md`**What it is.** GenTL is a C-function interface defined by EMVA's GenICam standard. A vendor implements it in a **GenTL producer** (a shared library with the \`.cti\` extension). Any **GenTL consumer** (an SDK, Halcon, a generic viewer) can load it.

**The object hierarchy** is \`System → Interface → Device → DataStream → Buffer\`.

| GenTL function (C) | Purpose |
|---|---|
| \`GCInitLib\`, \`TLOpen\` | Initialise the producer and open the System (transport layer) |
| \`TLUpdateInterfaceList\`, \`IFOpen\` | Enumerate and open an interface (a NIC or USB host controller) |
| \`IFUpdateDeviceList\`, \`DevOpen\` | Discover and open a camera |
| \`DevGetPort\` + GenApi | Read/write device registers (features) |
| \`DevOpenDataStream\` | Open a stream channel |
| \`DSAnnounceBuffer\` / \`DSAllocAndAnnounceBuffer\` | Tell the producer which memory may receive images |
| \`DSQueueBuffer\` | Put an empty buffer in the *input pool* |
| \`GCRegisterEvent(EVENT_NEW_BUFFER)\` + \`EventGetData\` | Wait for the next filled buffer |
| \`DSStartAcquisition\` / \`DSStopAcquisition\` | Start/stop the host side of the stream |

The camera side starts with the GenApi command \`AcquisitionStart\`.

**Buffer life cycle (key mental model):**

${F}text
announce ─► queue (input pool) ─► DMA fills ─► output queue ─► EventGetData returns it
   ▲                                                                 │
   └────────────── application processes, then re-queues ◄───────────┘
${F}

> [!PRINCIPLE]
> If the application does not re-queue buffers fast enough, the input pool becomes empty. The producer then has nowhere to put the next frame, and it is **dropped** (counted as lost or incomplete). Frame loss is often a buffer-ownership problem, not a bandwidth problem.`,
    },
    {
      id: 'sdk',
      title: 'The vendor SDK, API, DLLs and plugins',
      body: md`**SDK** (Software Development Kit) is the full package: native libraries, headers, managed wrappers, Python wheels, documentation, samples, viewer tools and often drivers. **API** is only the programming contract (function signatures and semantics). **DLL / .so** is the binary implementing it, loaded at run time.

A typical SDK layout on Windows:

| File type | Role |
|---|---|
| \`vendor_core.dll\` (native C/C++) | Core implementation; consumes the GenTL producer |
| \`*.cti\` | GenTL producer(s), USB and GigE |
| \`GenApi_*.dll\`, \`GCBase_*.dll\` | GenICam reference implementation |
| \`Vendor.NET.dll\` | Managed wrapper (C++/CLI or P/Invoke-based) |
| Python \`.whl\` | CPython extension module wrapping the native core |
| Image-conversion plugins | Debayering, pixel-format conversion |

**Bitness and ABI.** A 64-bit process can only load 64-bit DLLs. "BadImageFormatException" in .NET or "DLL load failed" in Python is almost always a bitness or dependency mismatch. Check it with \`dumpbin /dependents\` or Dependencies.exe.

**Plugins** are libraries discovered at run time (by path or environment variable). The GenTL producer search path \`GENICAM_GENTL64_PATH\` is the most important example. If two vendors' SDKs are installed, both producers may be found, and the same camera can appear twice.

Example with Baumer neoAPI in Python (API names taken from the neoAPI samples; check them against the documentation for your installed version):

${F}python
import neoapi

camera = neoapi.Cam()
camera.Connect()                      # first camera found; or Connect("serial")
camera.f.ExposureTime.Set(5000)       # microseconds (SFNC feature)
camera.f.PixelFormat.SetString("Mono8")
img = camera.GetImage()               # blocking acquisition of one image
if not img.IsEmpty():
    arr = img.GetNPArray()            # numpy view/copy of the pixel data
    print(arr.shape, arr.dtype)
${F}

> [!WARNING]
> SDK APIs change between major versions. Treat every code sample in this chapter as illustrative, and confirm the exact method names in the documentation shipped with your installed SDK.`,
    },
    {
      id: 'csharp-path',
      title: 'Tracing one C# GetImage() call down to the hardware and back',
      body: md`Suppose a C# application runs:

${F}csharp
using NeoAPI;                        // Baumer neoAPI .NET wrapper (illustrative)

var cam = new Cam();
cam.Connect();
cam.f.ExposureTime.Value = 2000;     // µs
using Image img = cam.GetImage(1000); // timeout in ms
${F}

**Downward path (control).**
1. **CLR → managed wrapper.** \`ExposureTime.Value = 2000\` is a property setter in the managed assembly.
2. **Managed → native transition.** The wrapper calls into the native core through **P/Invoke** (\`[DllImport]\` / \`LibraryImport\`) or a C++/CLI bridge. Arguments are *marshalled*: blittable types (int, double, pointers) are passed directly, while strings and arrays may be converted or copied.
3. **Native SDK → GenApi.** The core looks up the \`ExposureTime\` node in the camera's XML node map. It validates min/max/increment and computes the register address and value.
4. **GenApi → GenTL port.** The core calls \`GCWritePort(hDevPort, address, &value, &size)\` on the producer.
5. **GenTL producer → driver.** For USB3 Vision, the producer builds a **control command packet** (a WRITEMEM request) and submits it as a bulk OUT transfer on the control endpoint through the driver.
6. **Driver → xHCI → PHY → cable.** The controller serialises the transfer with 8b/10b (5 Gbps) or 128b/132b (10/20 Gbps) encoding over differential pairs.
7. **Camera.** The device's USB controller receives it. The firmware decodes WRITEMEM, writes the register and updates the sensor exposure registers (often over I²C/SPI) at the next frame boundary. It then sends an acknowledge packet back.

**Image path (upward).**
1. \`GetImage\` either waits on a buffer that the background stream has already filled, or starts acquisition (\`AcquisitionStart\` command) if needed.
2. The sensor integrates photons, reads out and digitises. The FPGA forms USB3 Vision stream packets (a **leader**, payload transfers and a **trailer** containing status and the actual size).
3. The host xHCI DMA-writes payload directly into one of the **announced buffers** in host RAM.
4. On completion, the driver signals the producer, and the producer moves the buffer to the output queue and fires \`EVENT_NEW_BUFFER\`.
5. The native core wraps the buffer in an image object (pointer, width, height, pixel format, timestamp, frame ID).
6. The managed wrapper returns an \`Image\` object that **references native memory**. Disposing it (\`using\`) gives the buffer back to the input pool.

> [!PRINCIPLE]
> Pixels are normally **not copied** between the DMA write and your \`Image\` object. A copy only happens when you convert (for example \`GetNPArray\` on an incompatible format, or \`Image.Convert("BGR8")\`) or when you copy into a \`byte[]\`.

> [!MISCONCEPTION]
> "The GC will clean up the image." The GC does not know that the native buffer is scarce. If you forget \`Dispose\`, the buffer stays out of the pool until a finalizer runs, which may be seconds later. Meanwhile the stream runs out of buffers and drops frames.`,
    },
    {
      id: 'interop',
      title: 'C# interoperability: P/Invoke, marshalling and pinning',
      body: md`**P/Invoke** lets managed code call exported C functions.

${F}csharp
using System.Runtime.InteropServices;

internal static partial class Native
{
    // Hypothetical C export:  int vl_get_frame(void* h, uint8_t* dst, int capacity, int timeoutMs);
    [LibraryImport("vendor_core", EntryPoint = "vl_get_frame")]
    internal static unsafe partial int GetFrame(nint handle, byte* dst, int capacity, int timeoutMs);
}

// Copy a native frame into a pooled managed array
byte[] frame = System.Buffers.ArrayPool<byte>.Shared.Rent(width * height);
unsafe
{
    fixed (byte* p = frame)               // pin only for the duration of the call
    {
        int rc = Native.GetFrame(handle, p, frame.Length, 1000);
        if (rc != 0) throw new InvalidOperationException($"vl_get_frame failed: {rc}");
    }
}
${F}

| Concept | Meaning | Pitfall |
|---|---|---|
| Blittable type | Same memory layout in managed and native code (int, double, structs of these) | \`bool\`, \`char\` and strings are *not* blittable |
| Pinning (\`fixed\`, \`GCHandle.Alloc(..., Pinned)\`) | Prevents the GC from moving an object during native access | Long-lived pins fragment the heap. Prefer native or pinned-array (\`GC.AllocateArray(pinned:true)\`) buffers |
| \`Span<byte>\` over native memory | \`new Span<byte>(ptr, length)\` gives safe indexing without copying | Must not outlive the native buffer |
| \`SafeHandle\` | Wraps a native handle with reliable release | Use it instead of raw \`IntPtr\` for device handles |
| Callbacks (\`delegate\` → function pointer) | Native code calls back into managed code | Keep a reference to the delegate, or the GC collects it and the native call crashes |

> [!WARNING]
> A native callback that throws a managed exception into native code is undefined behaviour. Wrap the body of every callback in \`try/catch\` and forward errors through a queue.`,
    },
    {
      id: 'python-bindings',
      title: 'Python bindings and NumPy buffer views',
      body: md`Python SDKs are CPython extension modules (written with pybind11, SWIG or the C API) that wrap the same native core. Images are usually exposed through the **buffer protocol** or as a NumPy array.

${F}python
import numpy as np
import cv2

arr = img.GetNPArray()          # may be a view on the native buffer
safe = np.array(arr, copy=True) # explicit copy if the buffer will be re-queued
edges = cv2.Canny(safe, 50, 150)
${F}

The key questions to answer from the SDK docs are these:
1. Is the returned array a **view** or a **copy**? If it is a view, it becomes invalid once the image object is released.
2. Is the **GIL released** during blocking calls such as \`GetImage\`? If it is, other Python threads can run while you wait.
3. For packed formats (\`Mono12p\`), does the binding unpack the data or return raw bytes?

> [!TROUBLESHOOT]
> If an array suddenly contains data from a later frame, you kept a view after the buffer was re-queued. Copy it, or hold the image object until you have finished processing.`,
    },
    {
      id: 'discovery',
      title: 'Device enumeration, discovery and connection',
      body: md`**USB3 Vision.** The camera is found through USB enumeration. The producer then reads the device's **USB3 Vision bootstrap registers** (manufacturer, model, serial, SBRM/SIRM addresses) to learn where the control and stream registers live.

**GigE Vision.** The host broadcasts a **GVCP DISCOVERY_CMD** (UDP port 3956) on each interface. Each camera answers with its MAC address, IP configuration, model and serial. If the camera's IP is on a different subnet, the SDK may offer **FORCEIP** to assign a temporary address. Connecting then means taking **control privilege** (exclusive or with switchover) by writing the CCP register, and starting a **heartbeat**. If the heartbeat stops (for example when you hit a debugger breakpoint), the camera releases control after its heartbeat timeout.

Connection-establishment checklist:
1. Enumerate interfaces → devices. Select by **serial number**, not by index, because the index order is not stable.
2. Open the device and read its XML. Check firmware and SFNC versions.
3. Load a known state: \`UserSetLoad\`, or set every feature you depend on explicitly.
4. Configure the stream: buffer count, packet size (GigE: \`GevSCPSPacketSize\`), inter-packet delay, resend.
5. Register events and callbacks, start acquisition, verify the first frame.

> [!TROUBLESHOOT]
> A GigE camera that is visible but cannot be opened usually means another process holds control privilege, the heartbeat has not expired yet, or a firewall blocks GVCP. Debug sessions should raise the heartbeat timeout (\`GevHeartbeatTimeout\`) temporarily.`,
    },
    {
      id: 'acquisition-models',
      title: 'Acquisition models: polling, blocking and callbacks',
      body: md`| Model | How it works | Pros | Cons |
|---|---|---|---|
| Blocking pull (\`GetImage(timeout)\`) | Your thread waits for the next filled buffer | Simple, deterministic | One thread per camera; the timeout must cover trigger gaps |
| Callback / event handler | The SDK thread invokes your function when a buffer is ready | Low latency, no polling | Runs on an **SDK thread**: must be fast and must never block |
| Grab loop with queue | A dedicated grab thread pulls images and pushes them to a work queue | Decouples acquisition from processing | Needs bounded queues and a back-pressure policy |

A callback is the right place to **hand off**, not to **process**. Rule of thumb: a callback should finish in well under one frame interval. At 100 fps that budget is 10 ms in total, and the callback should take less than 1 ms of it.`,
    },
    {
      id: 'threading',
      title: 'Threading, producer–consumer queues and buffer management',
      body: md`The canonical design is a **bounded producer–consumer pipeline**.

${F}csharp
using System.Threading.Channels;

var channel = Channel.CreateBounded<Frame>(new BoundedChannelOptions(8)
{
    FullMode = BoundedChannelFullMode.DropOldest,   // explicit back-pressure policy
    SingleReader = true, SingleWriter = true
});

// Producer: grab thread (or SDK callback)
async Task GrabLoop(CancellationToken ct)
{
    while (!ct.IsCancellationRequested)
    {
        using var img = cam.GetImage(1000);          // returns buffer to pool on Dispose
        if (img.IsEmpty) { stats.Timeouts++; continue; }
        var frame = Frame.CopyFrom(img);             // copy into a pooled array
        if (!channel.Writer.TryWrite(frame)) stats.Dropped++;
    }
}

// Consumer: processing thread
async Task ProcessLoop(CancellationToken ct)
{
    await foreach (var f in channel.Reader.ReadAllAsync(ct))
    {
        try { Measure(f); } finally { f.Return(); }  // return pooled array
    }
}
${F}

Design decisions you must make explicitly:

| Decision | Options |
|---|---|
| Copy or zero-copy? | Copying frees the SDK buffer immediately (safe). Zero-copy needs more SDK buffers and strict lifetime rules |
| Queue full policy | Drop newest, drop oldest, or block the producer (blocking moves the loss to the SDK pool) |
| Number of SDK buffers | Cover the worst-case processing hiccup: $N \geq \lceil t_{\text{hiccup}} \cdot \text{fps} \rceil + 2$ |
| Thread affinity | Pin the grab thread to a core and raise its priority. Keep the GUI thread out of the pipeline |

> [!CALCULATED]
> A camera running at 150 fps where the garbage collector can pause processing for up to 60 ms needs at least $\lceil 0.060 \times 150 \rceil + 2 = 9 + 2 = 11$ buffers to absorb that pause without loss.

> [!MISCONCEPTION]
> "More threads = faster." Processing one frame on many threads helps throughput but adds latency jitter. When results must come back in order (for example to drive a reject gate), tag every frame with its FrameID and timestamp and reorder at the output.`,
    },
    {
      id: 'native-memory',
      title: 'Native memory, buffer ownership and image metadata',
      body: md`An image buffer handed to you is described by **chunk data / buffer info**: base pointer, payload size, width, height, offset X/Y, padding X, **pixel format (PFNC code)**, timestamp (device ticks) and frame ID. When reading it, follow these rules:

- **Stride** = width × bytes-per-pixel + padding. Never assume the stride equals the width.
- **PFNC value**, not your assumption, decides how bytes map to pixels (for example \`Mono12p\` packs 2 pixels into 3 bytes).
- **Timestamps** come from the camera's clock. Convert them with \`GevTimestampTickFrequency\` / \`TimestampLatch\`, or use PTP (IEEE 1588) for multi-camera correlation.
- **FrameID gaps** reveal dropped frames even when the SDK does not report them.

| Who owns the memory? | Allocated by | Released by |
|---|---|---|
| SDK-allocated buffers | \`DSAllocAndAnnounceBuffer\` | Producer, on \`DSRevokeBuffer\`/close |
| User-allocated buffers | Your aligned allocation (\`NativeMemory.AlignedAlloc\`) | You, **after** revoking them from the stream |
| Converted image | SDK conversion function | Image object \`Dispose\` |`,
    },
    {
      id: 'error-handling',
      title: 'Error handling and recovery strategies',
      body: md`Classify errors by layer and recoverability:

| Error | Layer | Recovery |
|---|---|---|
| Feature write rejected (out of range, locked) | GenApi | Validate before writing; stop acquisition for locked features |
| Timeout waiting for a frame | Trigger/stream | Check that the trigger arrived (\`TriggerSource\`, counters); is the timeout larger than the trigger period? |
| Incomplete buffer / missing packets | Transport | GigE: enable resend, jumbo frames, larger receive buffers. USB: check the cable/controller |
| Device lost (unplugged, heartbeat) | Link/driver | Register the device-lost event, tear down cleanly, rediscover by serial, restore configuration |
| Out of buffers | Application | Faster release, more buffers, drop policy |

**Reconnection logic** should be a state machine (\`Disconnected → Connecting → Configuring → Streaming → Faulted\`), not nested try/catch blocks. Persist the full camera configuration as a user set or file so that recovery restores the identical state.`,
    },
    {
      id: 'diagnostics',
      title: 'Hardware diagnostics: what to log and where to look',
      body: md`Useful SFNC/vendor features for diagnosing problems (names vary; check your camera's feature tree):

| Feature / counter | Tells you |
|---|---|
| \`DeviceTemperature\` | Thermal state; noise and drift increase with heat |
| \`DeviceLinkSpeed\`, \`DeviceLinkThroughputLimit\` | Negotiated link and configured cap |
| \`AcquisitionFrameRate\` vs resulting frame rate | Whether exposure/readout limits the rate |
| Stream statistics (delivered, lost, incomplete, resend requests) | Transport health |
| \`EventFrameTriggerMissed\` / counters | Triggers arriving faster than the camera can accept them |
| \`LineStatus\` | Electrical state of I/O lines |

Log, per frame: **FrameID, device timestamp, host receive timestamp, processing start/end, queue depth**. Plotting these four timestamps shows immediately whether latency comes from transport, queueing or processing.

> [!TROUBLESHOOT]
> Always reproduce the issue in the **vendor viewer** first, with the same settings. If the viewer is fine, the problem is in your application stack. If the viewer fails too, look at the link, driver and camera.`,
    },
  ],
  keyFormulas: [
    { label: 'Frame interval', tex: String.raw`T_{\text{frame}} = \frac{1}{f_{\text{fps}}}` },
    { label: 'Required SDK buffers', tex: String.raw`N_{\text{buf}} \geq \left\lceil t_{\text{stall}}\, f_{\text{fps}} \right\rceil + 2` },
    { label: 'Image stride', tex: String.raw`\text{stride} = W \cdot B_{\text{px}} + P_{\text{row}}` },
    { label: 'Queue growth when processing is slower than arrival', tex: String.raw`\Delta Q(t) = \left(f_{\text{in}} - f_{\text{proc}}\right) t` },
    { label: 'Latency budget', tex: String.raw`L = t_{\text{exp}} + t_{\text{readout}} + t_{\text{transfer}} + t_{\text{queue}} + t_{\text{proc}}` },
  ],
  workedExamples: [
    {
      title: 'Sizing the buffer pool for a 5 MP USB3 camera',
      problem: md`A 2448 × 2048 Mono8 camera runs at 60 fps. The processing thread occasionally stalls for 120 ms (disk flush). How many SDK buffers are needed, and how much memory do they take?`,
      solution: md`Frame size: $2448 \times 2048 \times 1\,\text{B} = 5\,013\,504\,\text{B} \approx 5.01\,\text{MB}$.

Frames arriving during the stall: $0.120 \times 60 = 7.2 \Rightarrow 8$.

Buffers: $N \geq 8 + 2 = 10$.

Memory: $10 \times 5.01\,\text{MB} = 50.1\,\text{MB}$ (47.8 MiB).

> [!ASSUMPTION]
> No row padding, and one buffer stays in DMA flight while one is being processed (the +2).`,
    },
    {
      title: 'Is the callback too slow?',
      problem: md`A callback at 200 fps spends 3.5 ms converting BayerRG8 → BGR8 and 2 ms enqueuing. Is the design safe?`,
      solution: md`Frame interval: $1/200 = 5\,\text{ms}$. Callback time: $3.5 + 2 = 5.5\,\text{ms} > 5\,\text{ms}$.

Over one second the callback falls behind by $200 \times 0.5\,\text{ms} = 100\,\text{ms}$ of work. Buffers pile up in the output queue and the input pool drains.

Fix: hand off the raw buffer (or a copy, about 0.3 ms) in the callback and do the conversion on a worker pool.`,
    },
  ],
  revisionQuestions: [
    { q: 'What is the difference between an SDK, an API and a DLL?', a: 'The API is the contract of functions and semantics. The DLL is the binary implementing it. The SDK is the whole package: libraries, headers, wrappers, docs, tools and drivers.' },
    { q: 'What is a GenTL producer and how is it found?', a: 'It is a shared library (.cti) implementing the GenTL C interface for one transport technology. Consumers find it through the GENICAM_GENTL64_PATH (or GENICAM_GENTL32_PATH) environment variable.' },
    { q: 'Why can forgetting to dispose an image cause frame drops?', a: 'The image wraps an announced native buffer. Until it is released, that buffer cannot be re-queued, so the input pool runs dry and new frames have nowhere to go.' },
    { q: 'Where does the copy-free transfer of image data into host RAM happen?', a: 'The host controller (xHCI or the NIC with a filter driver) DMA-writes the payload directly into pre-announced, page-locked buffers.' },
    { q: 'Why should a camera be selected by serial number and not by index?', a: 'Enumeration order depends on discovery timing, ports and interfaces, so it is not stable across reboots or replugging.' },
    { q: 'What does a GigE Vision heartbeat do?', a: 'The controlling application periodically accesses the camera. If the camera does not see this within the heartbeat timeout, it releases control privilege so that another application can take over.' },
  ],
  exercises: [
    {
      title: 'Instrument your acquisition pipeline',
      task: md`In your current camera application, log FrameID, device timestamp, host receive time, processing start, processing end and queue depth for 10 000 frames. Plot latency components and detect FrameID gaps.`,
      hint: md`Use \`Stopwatch.GetTimestamp()\` in C# or \`time.perf_counter_ns()\` in Python. Any FrameID increment greater than 1 is a lost frame.`,
    },
    {
      title: 'Bounded queue experiment',
      task: md`Build a producer–consumer pipeline with a bounded channel of size 4. Inject a 200 ms sleep into the consumer every 50 frames. Compare the DropOldest, DropNewest and Wait policies by counting SDK-level lost frames and application-level dropped frames.`,
    },
  ],
  quiz: [
    { q: 'Which layer translates the feature name "ExposureTime" into a register address?', options: ['Kernel driver', 'GenApi using the camera XML', 'xHCI controller', 'Camera PHY'], answer: 1, explanation: 'The GenApi node map, built from the XML downloaded from the camera, maps feature names to registers.' },
    { q: 'A .NET app throws BadImageFormatException when loading the SDK. Most likely cause?', options: ['Wrong pixel format', '32/64-bit mismatch between process and native DLL', 'Camera firmware too old', 'USB cable too long'], answer: 1, explanation: 'This exception signals a binary format (bitness) mismatch.' },
    { q: 'What happens when the GenTL input buffer pool is empty while frames arrive?', options: ['The camera slows down automatically', 'Frames are dropped or flagged incomplete', 'The driver allocates new memory', 'The SDK blocks the sensor exposure'], answer: 1, explanation: 'With no buffer to DMA into, the producer discards the frame.' },
    { q: 'What should an SDK image callback ideally do?', options: ['Full measurement and database write', 'Hand off the frame quickly and return', 'Sleep until the next trigger', 'Reconfigure the camera'], answer: 1, explanation: 'Callbacks run on the SDK thread and must not block it.' },
    { q: 'Which GenTL call places an empty buffer in the input pool?', options: ['DSAnnounceBuffer', 'DSQueueBuffer', 'DSStartAcquisition', 'DevOpen'], answer: 1, explanation: 'Announce registers the memory; Queue makes it available for filling.' },
    { q: 'Why must a C# delegate passed as a native callback be stored in a field?', options: ['For performance', 'To keep the GC from collecting it while native code still holds the function pointer', 'Because delegates are blittable', 'To allow pinning'], answer: 1, explanation: 'Otherwise the native side calls a pointer to freed memory and crashes.' },
    { q: 'The stride of a 1001-pixel-wide Mono8 image with 4-byte row alignment is:', options: ['1001', '1002', '1004', '1008'], answer: 2, explanation: '1001 rounded up to a multiple of 4 gives 1004 bytes.' },
  ],
  flashcards: [
    { front: 'GenTL object hierarchy', back: 'System → Interface → Device → DataStream → Buffer' },
    { front: 'GENICAM_GENTL64_PATH', back: 'Environment variable listing the folders that contain 64-bit .cti GenTL producers.' },
    { front: 'P/Invoke', back: '.NET mechanism (DllImport/LibraryImport) to call exported native C functions with marshalling.' },
    { front: 'Blittable type', back: 'A type with an identical memory layout in managed and native code, so it is passed without conversion.' },
    { front: 'Zero-copy acquisition', back: 'DMA writes pixels directly into the buffer your application reads; no CPU copy.' },
    { front: 'FrameID gap', back: 'A jump in the frame counter, which reveals lost frames.' },
    { front: 'GVCP heartbeat', back: 'A periodic control access that keeps GigE control privilege; on timeout the camera releases control.' },
    { front: 'Back-pressure policy', back: 'An explicit rule for what to do when a queue is full: drop oldest, drop newest or block.' },
    { front: 'SafeHandle', back: '.NET wrapper guaranteeing that a native handle is released, even during exceptions.' },
    { front: 'Chunk data', back: 'Per-frame metadata appended by the camera (timestamp, exposure, counters, line status).' },
  ],
  glossary: [
    { term: 'SDK', definition: 'Software Development Kit: libraries, headers, wrappers, tools, documentation and drivers for a device family.' },
    { term: 'GenTL', definition: 'GenICam Transport Layer: a standard C interface for discovering devices and streaming buffers, implemented by producers (.cti).' },
    { term: 'GenApi', definition: 'GenICam module that interprets the camera XML and maps named features to registers.' },
    { term: 'SFNC', definition: 'Standard Features Naming Convention: the standard names and semantics of camera features (ExposureTime, Gain, TriggerMode, ...).' },
    { term: 'PFNC', definition: 'Pixel Format Naming Convention: standard pixel format names and numeric codes (Mono8, BayerRG12p, ...).' },
    { term: 'P/Invoke', definition: 'Platform Invocation Services in .NET, used to call native functions.' },
    { term: 'Pinning', definition: 'Preventing the garbage collector from moving a managed object while native code accesses it.' },
    { term: 'DMA', definition: 'Direct Memory Access: hardware writes data into RAM without CPU copying.' },
    { term: 'Producer–consumer', definition: 'A concurrency pattern where one thread produces items into a queue and another consumes them.' },
    { term: 'Control privilege', definition: 'GigE Vision ownership right that allows one application to write camera registers.' },
  ],
  references: [
    { title: 'EMVA GenICam standard (GenTL, GenApi, SFNC, PFNC)', url: 'https://www.emva.org/standards-technology/genicam/', kind: 'standard' },
    { title: 'GenICam downloads and documents', url: 'https://www.emva.org/standards-technology/genicam/genicam-downloads/', kind: 'standard' },
    { title: 'A3 GigE Vision standard', url: 'https://www.automate.org/vision/vision-standards/vision-standards-gige-vision', kind: 'standard' },
    { title: 'A3 USB3 Vision standard', url: 'https://www.automate.org/vision/vision-standards/vision-standards-usb3-vision', kind: 'standard' },
    { title: 'Baumer neoAPI', url: 'https://www.baumer.com/int/en/product-overview/industrial-cameras-image-processing/software/baumer-neoapi/c/42528', kind: 'documentation' },
    { title: 'Microsoft Docs: Native interoperability (P/Invoke)', url: 'https://learn.microsoft.com/en-us/dotnet/standard/native-interop/pinvoke', kind: 'documentation' },
    { title: 'Microsoft Docs: System.Threading.Channels', url: 'https://learn.microsoft.com/en-us/dotnet/core/extensions/channels', kind: 'documentation' },
    { title: 'Intel RealSense SDK 2.0 (librealsense)', url: 'https://github.com/IntelRealSense/librealsense', kind: 'documentation' },
  ],
};

export default chapter;
