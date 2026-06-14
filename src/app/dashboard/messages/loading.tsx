export default function MessagesLoading() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="h-7 w-32 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-4 w-72 animate-pulse rounded-lg bg-slate-100" />
      </div>
      <div className="h-[640px] animate-pulse rounded-2xl border border-sy-green-100 bg-white" />
    </div>
  );
}
