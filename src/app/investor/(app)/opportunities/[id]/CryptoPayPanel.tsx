"use client";

import { FormEvent, useEffect, useMemo, useState, useTransition } from "react";
import QRCode from "qrcode";
import { enabledCryptoPaymentOptions, type CryptoPaymentOption } from "@/data/cryptoPayments";
import { reportCryptoPaymentAction } from "./pay-actions";

function CopyAddressButton({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-secondary !py-1"
      onClick={async () => {
        await navigator.clipboard.writeText(address);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied" : "Copy address"}
    </button>
  );
}

type Step = "currency" | "network" | "details";

function PaymentDetails({
  offeringPortalId, balanceText, selected, onChangeCurrency, onChangeNetwork, showNetworkBack,
}: {
  offeringPortalId: number;
  balanceText: string;
  selected: CryptoPaymentOption;
  onChangeCurrency: () => void;
  onChangeNetwork: () => void;
  showNetworkBack: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [txHash, setTxHash] = useState("");
  const [amountText, setAmountText] = useState("");
  const [status, setStatus] = useState<"idle" | "submitted" | "error">("idle");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const address = selected.walletAddress;
    if (!address) return;
    QRCode.toDataURL(address, { margin: 1, width: 220 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [selected.walletAddress]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("idle");
    setError("");
    startTransition(async () => {
      const result = await reportCryptoPaymentAction(offeringPortalId, selected.id, txHash, amountText);
      if (result.ok) {
        setStatus("submitted");
      } else {
        setStatus("error");
        setError(result.error);
      }
    });
  }

  if (status === "submitted") {
    return (
      <div className="text-center py-4">
        <p className="font-bold text-lg">Thank you — reference received</p>
        <p className="muted text-sm mt-2 max-w-md mx-auto">
          Your transaction reference has been forwarded to our team for verification. We&apos;ve
          emailed you a confirmation that we received it — that confirms the reference, not yet
          the payment itself. Once the transfer is checked against the blockchain, your
          commitment will be credited.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap gap-4 text-xs">
        <button type="button" onClick={onChangeCurrency} className="muted underline">← Change currency</button>
        {showNetworkBack && (
          <button type="button" onClick={onChangeNetwork} className="muted underline">← Change network</button>
        )}
      </div>

      <div className="mt-5 flex flex-col items-center text-center">
        {qrDataUrl && (
          // QR code encodes only the public wallet address — safe to display.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qrDataUrl} alt={`QR code for the ${selected.displayName} address`} width={180} height={180} className="rounded border hair bg-white" />
        )}
        <p className="mt-4 text-xs uppercase tracking-wide muted">{selected.displayName} — {selected.network} network</p>
        <p className="mt-2 max-w-full break-all font-mono text-sm">{selected.walletAddress}</p>
        <div className="mt-3"><CopyAddressButton address={selected.walletAddress ?? ""} /></div>
      </div>

      <p className="mt-5 text-center text-sm">
        Send only {selected.asset} on the {selected.network} network to this address. Sending an
        unsupported asset or using the wrong network may result in permanent loss.
      </p>
      <p className="mt-2 text-center text-sm muted">
        Send {selected.asset} to the value of your outstanding balance ({balanceText}), allowing
        for your wallet or exchange&apos;s sending fee.
      </p>
      {selected.notes && <p className="mt-2 text-center text-sm muted">{selected.notes}</p>}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4 border-t hair pt-6">
        <div>
          <p className="font-bold">After you&apos;ve sent it</p>
          <p className="mt-1 text-sm muted">
            Copy the transaction ID (also called the hash or TxID) from your wallet or exchange
            and paste it here. Submitting it doesn&apos;t confirm payment — our team checks every
            transaction on the blockchain before crediting your commitment.
          </p>
        </div>
        <div>
          <label htmlFor="cp-hash" className="label">Transaction hash</label>
          <input
            id="cp-hash" required value={txHash} onChange={(e) => setTxHash(e.target.value)}
            placeholder="Paste your transaction hash"
            className="w-full rounded border hair px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="cp-amount" className="label">Amount sent (optional)</label>
          <input
            id="cp-amount" value={amountText} onChange={(e) => setAmountText(e.target.value)}
            placeholder={`e.g. 1.25 ${selected.asset}`}
            className="w-full rounded border hair px-3 py-2 text-sm"
          />
        </div>
        <button type="submit" disabled={pending} className="btn btn-primary w-full disabled:opacity-50">
          {pending ? "Submitting…" : "Submit payment reference"}
        </button>
        {status === "error" && <p className="text-sm" style={{ color: "var(--color-danger)" }}>{error}</p>}
      </form>
    </div>
  );
}

export function CryptoPayPanel({ offeringPortalId, balanceText }: { offeringPortalId: number; balanceText: string }) {
  const options = enabledCryptoPaymentOptions();
  const assets = useMemo(() => {
    const order: string[] = [];
    const byAsset = new Map<string, CryptoPaymentOption[]>();
    for (const o of options) {
      if (!byAsset.has(o.asset)) { byAsset.set(o.asset, []); order.push(o.asset); }
      byAsset.get(o.asset)!.push(o);
    }
    return order.map((asset) => ({ asset, options: byAsset.get(asset)! }));
  }, [options]);

  const [step, setStep] = useState<Step>("currency");
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const assetOptions = assets.find((a) => a.asset === selectedAsset)?.options ?? [];
  const selected = assetOptions.find((o) => o.id === selectedId) ?? null;

  if (options.length === 0) return null;

  function chooseAsset(asset: string) {
    const opts = assets.find((a) => a.asset === asset)?.options ?? [];
    setSelectedAsset(asset);
    if (opts.length === 1) { setSelectedId(opts[0].id); setStep("details"); }
    else { setSelectedId(null); setStep("network"); }
  }

  return (
    <div className="mt-6 border-t hair pt-5">
      <h3 className="text-lg font-bold">Or pay with crypto</h3>
      <p className="text-sm muted mt-1">
        Send crypto directly to one of our wallet addresses, then report the transaction
        reference here. Our team verifies it on the blockchain and credits your commitment —
        the same manual check as a wire.
      </p>

      <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wide muted mt-4">
        {(["currency", "network", "details"] as Step[]).map((s, i) => (
          <span key={s} className="flex items-center gap-2">
            <span className={s === step ? "font-bold" : ""} style={s === step ? { color: "var(--text)" } : undefined}>
              {s === "currency" ? "Currency" : s === "network" ? "Network" : "Our address"}
            </span>
            {i < 2 && <span aria-hidden="true">›</span>}
          </span>
        ))}
      </div>

      {step === "currency" && (
        <div className="mt-4">
          <p className="mb-3 text-sm muted">Select a cryptocurrency to pay with.</p>
          <div className="flex flex-wrap gap-2">
            {assets.map((a) => (
              <button key={a.asset} type="button" onClick={() => chooseAsset(a.asset)} className="btn btn-secondary !py-1">
                {a.asset}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === "network" && (
        <div className="mt-4">
          <p className="mb-3 text-sm muted">
            {selectedAsset} is available on more than one network — select the one you&apos;re sending from.
          </p>
          <div className="flex flex-wrap gap-2">
            {assetOptions.map((o) => (
              <button key={o.id} type="button" onClick={() => { setSelectedId(o.id); setStep("details"); }} className="btn btn-secondary !py-1">
                {o.network}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setStep("currency")} className="mt-4 text-xs muted underline">← Change currency</button>
        </div>
      )}

      {step === "details" && selected && (
        <div className="mt-4">
          <PaymentDetails
            offeringPortalId={offeringPortalId}
            balanceText={balanceText}
            selected={selected}
            onChangeCurrency={() => { setStep("currency"); setSelectedAsset(null); setSelectedId(null); }}
            onChangeNetwork={() => setStep("network")}
            showNetworkBack={assetOptions.length > 1}
          />
        </div>
      )}
    </div>
  );
}
