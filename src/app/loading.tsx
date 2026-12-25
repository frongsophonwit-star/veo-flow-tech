export default function Loading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="กำลังโหลดข้อมูล">
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-lg bg-slate-800/90" />
        <div className="h-4 w-80 rounded-md bg-slate-800/60" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-24 rounded-xl border border-slate-800 bg-slate-900/70"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-64 rounded-xl border border-slate-800 bg-slate-900/70" />
        <div className="h-64 rounded-xl border border-slate-800 bg-slate-900/70" />
      </div>
    </div>
  );
}
