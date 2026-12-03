import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const updateInstalled = () => setInstalled(displayMode.matches || window.navigator.standalone === true);
    const capturePrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const appInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setShowHelp(false);
    };

    updateInstalled();
    displayMode.addEventListener?.('change', updateInstalled);
    window.addEventListener('beforeinstallprompt', capturePrompt);
    window.addEventListener('appinstalled', appInstalled);
    return () => {
      displayMode.removeEventListener?.('change', updateInstalled);
      window.removeEventListener('beforeinstallprompt', capturePrompt);
      window.removeEventListener('appinstalled', appInstalled);
    };
  }, []);

  if (installed) return null;

  async function install() {
    if (!installPrompt) {
      setShowHelp(true);
      return;
    }

    const prompt = installPrompt;
    setInstallPrompt(null);
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') setInstalled(true);
  }

  return <>
    <button type="button" onClick={install} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-800" aria-label="Install Ledgerly as a desktop app" title="Install Ledgerly as a desktop app">
      <Download size={17}/><span className="hidden sm:inline">Install app</span>
    </button>
    {showHelp && <div className="no-print fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowHelp(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="install-help-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div><h2 id="install-help-title" className="text-lg font-semibold text-slate-800">Install Ledgerly</h2><p className="mt-1 text-sm text-slate-500">Open this page in Chrome or Microsoft Edge to add it to your desktop.</p></div>
          <button type="button" onClick={() => setShowHelp(false)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close install instructions"><X size={18}/></button>
        </div>
        <p className="text-sm leading-6 text-slate-600">In Chrome, choose <strong>Install Ledgerly</strong> from the browser menu or install icon in the address bar. In Edge, choose <strong>Apps</strong> → <strong>Install this site as an app</strong>.</p>
        <p className="mt-3 text-xs leading-5 text-slate-400">If the install option is missing, make sure you opened Ledgerly at its local address and reload the page once.</p>
        <div className="mt-5 flex justify-end"><button type="button" onClick={() => setShowHelp(false)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Got it</button></div>
      </section>
    </div>}
  </>;
}
