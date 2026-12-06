export default function Loader({ label = 'Loading...', fullScreen = false }) {
  const content = (
    <div className="flex flex-col items-center justify-center gap-3 py-8">
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-[#2563EB]" />
      <p className="text-sm font-medium text-[#6B7280]">{label}</p>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        {content}
      </div>
    );
  }

  return content;
}
