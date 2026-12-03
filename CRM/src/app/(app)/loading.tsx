// Показывается мгновенно при переходах между разделами, пока сервер готовит страницу
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Загрузка" className="animate-pulse space-y-4 motion-reduce:animate-none">
      <div className="h-7 w-48 rounded-[8px] bg-line/70" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-[10px] border border-line bg-surface" />)}
      </div>
      <div className="h-64 rounded-[10px] border border-line bg-surface" />
    </div>
  );
}
