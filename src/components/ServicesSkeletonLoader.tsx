import React from 'react';

interface ServicesSkeletonLoaderProps {
  count?: number;
}

export const ServicesSkeletonLoader: React.FC<ServicesSkeletonLoaderProps> = ({ count = 8 }) => {
  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      {/* MOBILE SKELETON CARDS (< sm) */}
      <div className="block sm:hidden space-y-3">
        {Array.from({ length: Math.min(count, 5) }).map((_, idx) => (
          <div
            key={`mob-skel-${idx}`}
            className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div className="h-5 w-16 bg-slate-200 dark:bg-slate-800 rounded-md"></div>
                <div className="h-4 w-12 bg-slate-200 dark:bg-slate-800 rounded"></div>
                <div className="h-4 w-14 bg-indigo-100 dark:bg-indigo-950/60 rounded"></div>
              </div>
              <div className="h-6 w-20 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
            </div>

            <div className="space-y-1.5">
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6"></div>
              <div className="h-3 bg-slate-100 dark:bg-slate-800/60 rounded w-full"></div>
              <div className="h-3 bg-slate-100 dark:bg-slate-800/60 rounded w-3/4"></div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-slate-50 dark:bg-slate-800/40 p-2 rounded-xl border border-slate-100 dark:border-slate-800/80">
              <div className="space-y-1">
                <div className="h-2.5 w-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
                <div className="h-3.5 w-14 bg-slate-200 dark:bg-slate-800 rounded"></div>
              </div>
              <div className="space-y-1">
                <div className="h-2.5 w-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
                <div className="h-3.5 w-14 bg-slate-200 dark:bg-slate-800 rounded"></div>
              </div>
              <div className="space-y-1">
                <div className="h-2.5 w-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
                <div className="h-3.5 w-14 bg-slate-200 dark:bg-slate-800 rounded"></div>
              </div>
            </div>

            <div className="h-10 bg-gradient-to-r from-indigo-500/20 to-purple-500/20 rounded-xl w-full"></div>
          </div>
        ))}
      </div>

      {/* DESKTOP SKELETON TABLE (>= sm) */}
      <div className="hidden sm:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-400 uppercase font-bold text-[11px] border-b border-slate-200 dark:border-slate-800 tracking-wider">
            <tr>
              <th className="py-3.5 px-4 w-16">ID</th>
              <th className="py-3.5 px-4">Service</th>
              <th className="py-3.5 px-4 whitespace-nowrap">Tarif / 1k</th>
              <th className="py-3.5 px-4 whitespace-nowrap">Min / Max</th>
              <th className="py-3.5 px-4 whitespace-nowrap">Délai Moyen</th>
              <th className="py-3.5 px-4 whitespace-nowrap">Garantie</th>
              <th className="py-3.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: count }).map((_, idx) => (
              <tr key={`desk-skel-${idx}`}>
                {/* ID */}
                <td className="py-4 px-4">
                  <div className="h-4 w-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
                </td>

                {/* Service Details */}
                <td className="py-4 px-4 max-w-md">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded-md"></div>
                      <div className="h-4 w-14 bg-indigo-100 dark:bg-indigo-950/60 rounded-md"></div>
                      <div className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    </div>
                    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-4/5"></div>
                    <div className="h-3 bg-slate-100 dark:bg-slate-800/60 rounded w-2/3"></div>
                  </div>
                </td>

                {/* Tarif */}
                <td className="py-4 px-4 whitespace-nowrap">
                  <div className="space-y-1.5">
                    <div className="h-5 w-20 bg-slate-200 dark:bg-slate-800 rounded-md"></div>
                    <div className="h-3 w-16 bg-slate-100 dark:bg-slate-800/60 rounded"></div>
                  </div>
                </td>

                {/* Min / Max */}
                <td className="py-4 px-4 whitespace-nowrap">
                  <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded"></div>
                </td>

                {/* Délai Moyen */}
                <td className="py-4 px-4 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <div className="w-3.5 h-3.5 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                    <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
                  </div>
                </td>

                {/* Garantie */}
                <td className="py-4 px-4 whitespace-nowrap">
                  <div className="h-5 w-20 bg-emerald-100 dark:bg-emerald-950/50 rounded-md"></div>
                </td>

                {/* Action */}
                <td className="py-4 px-4 text-right whitespace-nowrap">
                  <div className="inline-block h-8 w-24 bg-indigo-100 dark:bg-indigo-950/60 rounded-xl"></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Skeleton Footer */}
        <div className="bg-slate-50 dark:bg-slate-800/80 px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded"></div>
          <div className="h-6 w-32 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
        </div>
      </div>
    </div>
  );
};
