import { ConnectExtension } from "@/components/connect-extension";

export default function ExtensionPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Browser extension</h1>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Install the extension for your browser (Chrome, Edge, Firefox; Safari on Mac via the companion app).</li>
        <li>Come back to this page and press <em>Connect</em>.</li>
        <li>Open a job application, press the floating button, and review each answer before filling.</li>
      </ol>
      <ConnectExtension />
      <p className="muted text-sm">The extension never submits an application. You always press the final button yourself.</p>
    </div>
  );
}
