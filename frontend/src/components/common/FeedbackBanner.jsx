import { useEffect, useRef } from 'react';

/**
 * Dismissible status banner that clears automatically after a short delay.
 */
export default function FeedbackBanner({ feedback, onDismiss, duration = 4000 }) {
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!feedback?.text) return undefined;
    const timeoutMs = feedback.type === 'error' ? Math.max(duration, 6000) : duration;
    const timer = setTimeout(() => {
      onDismissRef.current?.();
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [feedback, duration]);

  if (!feedback?.text) return null;

  return (
    <div
      className={`px-4 py-3 rounded-2xl border text-sm flex items-center justify-between ${
        feedback.type === 'error'
          ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]'
          : 'bg-[#52796F]/10 border-[#52796F]/30 text-[#52796F]'
      }`}
    >
      <span>{feedback.text}</span>
      <button
        type="button"
        onClick={() => onDismissRef.current?.()}
        className="text-xs font-medium underline cursor-pointer ml-4 shrink-0"
      >
        Dismiss
      </button>
    </div>
  );
}
