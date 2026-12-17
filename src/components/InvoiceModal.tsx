import React from 'react';
import { Printer, X, Zap, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { WalletTransaction, Currency } from '../types';
import { formatCurrency, formatDate } from '../lib/formatters';
import { BrandLogo } from './BrandLogo';
import { PaymentIcon } from './PaymentIcon';

interface InvoiceModalProps {
  transaction: WalletTransaction | null;
  currency: Currency;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  transaction,
  currency,
  onClose,
}) => {
  if (!transaction) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-8 space-y-6 text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <BrandLogo size="sm" subtitle="Facturation Officielle ThiBoost" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la facture"
            className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Invoice Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-slate-400 dark:text-slate-500 font-bold uppercase text-[10px] tracking-wider">Facturé à</div>
            <div className="font-bold text-slate-900 dark:text-white text-sm mt-0.5">Compte Client ThiBoost</div>
            <div className="text-slate-500 dark:text-slate-400">Client ThiBoost Certifié</div>
            <div className="text-slate-500 dark:text-slate-400">Afrique / International</div>
          </div>

          <div className="sm:text-right">
            <div className="text-slate-400 dark:text-slate-500 font-bold uppercase text-[10px] tracking-wider">N° Reçu / Facture</div>
            <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-sm mt-0.5 tabular-nums-data">
              {transaction.invoiceNumber}
            </div>
            <div className="text-slate-500 dark:text-slate-400 tabular-nums-data">Date : {formatDate(transaction.date)}</div>
            <div className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center sm:justify-end gap-1 mt-1 text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Payé & Validé
            </div>
          </div>
        </div>

        {/* Item table */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto text-xs shadow-2xs">
          <table className="w-full text-left min-w-[320px]">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 uppercase font-bold text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Méthode</th>
                <th className="py-2.5 px-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              <tr className="bg-white dark:bg-slate-900">
                <td className="py-3 px-3">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Recharge Portefeuille ThiboosT Africa SMM
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">Réf : {transaction.id}</div>
                </td>
                <td className="py-3 px-3 text-slate-700 dark:text-slate-300 font-medium">
                  <div className="flex items-center gap-1.5">
                    <PaymentIcon operator={transaction.method} className="w-5 h-5 rounded-md shadow-2xs shrink-0" />
                    <span>{transaction.method}</span>
                  </div>
                </td>
                <td className="py-3 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400 text-sm tabular-nums-data whitespace-nowrap">
                  {formatCurrency(Math.abs(transaction.amountUSD), currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Total calculation */}
        <div className="space-y-1 text-xs text-right pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">
            Sous-total :{' '}
            <strong className="text-slate-800 dark:text-slate-200 font-semibold tabular-nums-data">
              {formatCurrency(Math.abs(transaction.amountUSD), currency)}
            </strong>
          </div>
          <div className="text-slate-500 dark:text-slate-400">
            TVA / Frais : <strong className="text-slate-800 dark:text-slate-200 font-semibold tabular-nums-data">0.00 $</strong>
          </div>
          <div className="text-sm font-bold text-slate-900 dark:text-white pt-1">
            Total Réglé :{' '}
            <span className="text-emerald-700 dark:text-emerald-400 font-black text-base tabular-nums-data">
              {formatCurrency(Math.abs(transaction.amountUSD), currency)}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            Certifié authentique • ThiboosT Africa
          </span>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimer / Télécharger</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
