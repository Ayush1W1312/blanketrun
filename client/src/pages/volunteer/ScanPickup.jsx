// Owner: M4. Scan the signed pickup QR with the camera, or paste the code text.
// Browsers allow the camera only on HTTPS or localhost; the paste box always works.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CameraOff, CheckCircle2, ClipboardPaste } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { PageHeader } from '../../components/PlannedPage';
import BundleCard from '../../components/BundleCard';
import { Button, Card, useToast } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';

const READER_ID = 'pickup-qr-reader';

export default function ScanPickup() {
  const toast = useToast();
  const scannerRef = useRef(null);
  const busyRef = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const stopCamera = async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    setScanning(false);
    if (s) {
      try {
        await s.stop();
        s.clear();
      } catch {
        /* already stopped */
      }
    }
  };

  useEffect(() => () => {
    stopCamera();
  }, []);

  const submit = async (payload) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    try {
      const bundle = await bundlesApi.verifyPickup(payload.trim());
      await stopCamera();
      setResult(bundle);
      toast.success(`Pickup verified for ${bundle.code}`);
    } catch (err) {
      toast.error(err);
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    if (!window.isSecureContext) {
      setCameraError('The camera needs HTTPS or localhost. Paste the code below instead.');
      return;
    }
    try {
      const scanner = new Html5Qrcode(READER_ID);
      scannerRef.current = scanner;
      setScanning(true);
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, (decoded) => submit(decoded), () => {});
    } catch (err) {
      scannerRef.current = null;
      setScanning(false);
      setCameraError(`Could not open the camera (${err?.message || err}). Paste the code below instead.`);
    }
  };

  if (result) {
    return (
      <div className="max-w-2xl space-y-6">
        <PageHeader title="Picked up" subtitle="Now take the bundle to the shelter." />
        <BundleCard bundle={result}>
          <p className="flex w-full items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden /> QR verified. At the shelter, ask for their 6-digit delivery code.
          </p>
          <Link to={`/volunteer/confirm?bundle=${result._id}`}>
            <Button>Enter delivery code</Button>
          </Link>
          <Link to="/volunteer/my-tasks">
            <Button variant="outline">My deliveries</Button>
          </Link>
        </BundleCard>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Scan pickup QR" subtitle="Scan the code on the bundle at the collection centre. Each code works once." />
      <Card title="Camera">
        <div id={READER_ID} className="mx-auto w-full max-w-sm overflow-hidden rounded-lg bg-slate-50" />
        {cameraError && <p className="mt-3 text-sm text-amber-700">{cameraError}</p>}
        <div className="mt-4 flex justify-center">
          {scanning ? (
            <Button variant="outline" icon={CameraOff} onClick={stopCamera}>
              Stop camera
            </Button>
          ) : (
            <Button icon={Camera} onClick={startCamera}>
              Start camera
            </Button>
          )}
        </div>
      </Card>
      <Card title="Or paste the code" subtitle="The admin can copy the code text if the camera is not available.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
          className="space-y-3"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            aria-label="Pickup code text"
            placeholder="eyJhbGciOi..."
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-ember-500 focus:outline-none focus:ring-2 focus:ring-ember-100"
          />
          <Button type="submit" icon={ClipboardPaste} loading={submitting} disabled={text.trim().length < 10}>
            Verify pickup
          </Button>
        </form>
      </Card>
    </div>
  );
}
