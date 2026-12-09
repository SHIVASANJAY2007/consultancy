import { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Modal } from './Modal';
import { Button } from './Button';

export function BarcodeScannerModal({ open, onClose, onDetected }) {
  const [manualCode, setManualCode] = useState('');
  const [scanError, setScanError] = useState(null);
  const scannerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const scanner = new Html5QrcodeScanner(
          'smartmart-barcode-reader',
          { fps: 10, qrbox: { width: 250, height: 140 } },
          false
        );
        scanner.render(
          (decodedText) => {
            scanner.clear().catch(() => {});
            onDetected?.(decodedText);
            onClose?.();
          },
          () => {}
        );
        scannerRef.current = scanner;
      } catch (err) {
        setScanError('Camera unavailable in this browser. Enter barcode manually below.');
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, onDetected, onClose]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onDetected?.(manualCode.trim());
    setManualCode('');
    onClose?.();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Product Barcode"
      subtitle="Point camera at EAN/UPC barcode or type / scan with USB scanner"
      size="md"
    >
      <div className="space-y-4">
        <div id="smartmart-barcode-reader" className="rounded-lg overflow-hidden border" style={{ borderColor: 'var(--color-border)' }} />
        {scanError && (
          <p className="text-xs" style={{ color: 'var(--color-warning)' }}>
            {scanError}
          </p>
        )}
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Enter or scan barcode (e.g. 890105801000)"
            className="flex-1 rounded-md border px-3 py-2 text-sm font-mono-num"
            style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
          />
          <Button type="submit">Lookup</Button>
        </form>
      </div>
    </Modal>
  );
}
