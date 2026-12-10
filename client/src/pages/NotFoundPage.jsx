import { Link } from 'react-router-dom';
import { Home, Layers } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center text-slate-900">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
        <Layers className="h-6 w-6" />
      </div>
      <h1 className="mt-6 text-4xl font-bold tracking-tight">404 — Page Not Found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
      >
        <Home className="h-4 w-4" />
        Back to Home
      </Link>
    </div>
  );
}
