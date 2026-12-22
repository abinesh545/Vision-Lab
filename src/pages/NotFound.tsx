import { Link } from 'react-router-dom';
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-20 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">The requested page does not exist in this version of VisionLab.</p>
      <Link className="btn-primary mt-6" to="/">Go to dashboard</Link>
    </div>
  );
}
