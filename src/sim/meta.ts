export interface SimMeta {
  id: string;
  title: string;
  description: string;
  chapter: string;
}

export const SIMULATORS: SimMeta[] = [
  { id: 'optical-bench', title: 'Optical bench', description: 'Thin-lens ray tracing: object distance, focal length, sensor position, aperture, defocus and circle of confusion.', chapter: 'm03' },
  { id: 'sensor', title: 'Camera sensor', description: 'Photons → photodiode → charge → voltage → ADC → digital code with QE, full well, noise and gain.', chapter: 'm06' },
  { id: 'bayer', title: 'Bayer & demosaicing', description: 'Inspect a Bayer mosaic photosite by photosite and reconstruct RGB with nearest-neighbour and bilinear interpolation.', chapter: 'm08' },
  { id: 'memory', title: 'Image memory inspector', description: 'Byte-level layout of RAW8/10/12 packed & unpacked, RGB24/48, stride, padding and channel order.', chapter: 'm11' },
  { id: 'usb', title: 'USB line coding', description: 'Bit stuffing, NRZI, clock recovery and 8b/10b with running disparity — encode, transmit, decode.', chapter: 'm18' },
  { id: 'stereo', title: 'Stereo triangulation', description: 'Baseline, focal length, disparity and depth uncertainty with live triangulation geometry.', chapter: 'm20' },
  { id: 'laser-profile', title: 'Laser profile scanner', description: 'Profile slices collected at a given speed and frequency build a point cloud of the object.', chapter: 'm21' },
  { id: 'bandwidth-pipeline', title: 'Bandwidth pipeline', description: 'Discrete-event queue simulation: camera → buffer → link → host → processing → disk with drops and bottlenecks.', chapter: 'm15' },
];
