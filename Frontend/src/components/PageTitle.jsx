import { ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export default function PageTitle({ title, description, action }) {
  const { pathname } = useLocation();
  return <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <div className="mb-2 flex items-center gap-1 text-xs font-medium text-slate-400"><Link to="/" className="hover:text-blue-600">Home</Link><ChevronRight size={13}/><span className="text-slate-500">{title}</span></div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
    </div>
    {action}
  </div>;
}
