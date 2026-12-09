import { MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatAiErrorMessage } from '../../utils/aiError';
import TranslationTree from '../common/TranslationTree';

const ADMIN_PROMPTS = [
  'Which materials are running low?',
  'How many orders are delayed?',
  'How much payment is pending?',
];

const ARTISAN_PROMPTS = [
  'What work assignments do I have?',
  'How much payment is pending for me?',
];

function getGreeting(isArtisan) {
  return isArtisan
    ? 'Namaste! Ask me about your assigned craft batches, attendance, or pending wage payouts.'
    : 'Namaste! Ask Kottravai AI about material stock, delayed orders, production, payments, or artisan output.';
}

export default function GlobalChatbot() {
  const { i18n, t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const requestIdRef = useRef(0);
  const userId = user?._id || user?.id;
  const isArtisan = user?.role === 'Artisan';

  useEffect(() => {
    if (!userId) return;
    requestIdRef.current += 1;
    setMessages([
      {
        role: 'assistant',
        text: t(getGreeting(isArtisan), { defaultValue: getGreeting(isArtisan) }),
      },
    ]);
    setQuestion('');
    setAsking(false);
  }, [userId, isArtisan, i18n.resolvedLanguage, t]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && (messages.length > 1 || asking)) {
      messagesEndRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [isOpen, messages, asking]);

  if (!isAuthenticated || !user) return null;

  async function sendQuestion(textToAsk) {
    const trimmed = textToAsk.trim();
    if (!trimmed || asking) return;

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setMessages((current) => [...current, { role: 'user', text: trimmed }]);
    setQuestion('');
    setAsking(true);

    const recentHistory = messages
      .filter((msg, idx) => idx > 0 && !msg.isError)
      .slice(-4)
      .map((msg) => ({ role: msg.role, text: msg.text }));

    try {
      const response = await api.post('/ai/chat', {
        question: trimmed,
        language: i18n.resolvedLanguage?.startsWith('ta') ? 'ta' : 'en',
        history: recentHistory,
      });
      if (requestIdRef.current !== requestId) return;
      const data = response.data?.data;
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          text: data?.answer || 'No response received.',
          note: data?.note,
        },
      ]);
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          text: formatAiErrorMessage(error, 'Unable to process your question right now.'),
          isError: true,
        },
      ]);
    } finally {
      if (requestIdRef.current === requestId) setAsking(false);
    }
  }

  const promptChips = isArtisan ? ARTISAN_PROMPTS : ADMIN_PROMPTS;

  return (
    <TranslationTree>
    <>
      {isOpen && (
        <section
          aria-labelledby="kottravai-chat-title"
          aria-modal="false"
          className="fixed right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex h-[min(560px,calc(100dvh-6rem))] w-[min(390px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[#E3D8C8] bg-[#FFFCF5] text-[#292524] shadow-[0_20px_60px_rgba(41,37,36,0.16)] sm:right-6 sm:bottom-6 sm:h-[min(560px,calc(100dvh-3rem))]"
          onKeyDown={(event) => {
            if (event.key === 'Escape') setIsOpen(false);
          }}
          role="dialog"
        >
          <header className="flex shrink-0 items-center justify-between border-b border-[#E3D8C8] px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E3D8C8] bg-[#F0E9DC] text-[#8B4513]">
                <Sparkles aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold" id="kottravai-chat-title">
                  Ask Kottravai AI
                </h2>
                <p className="text-[11px] text-[#78716C]">Your ERP assistant</p>
              </div>
            </div>
            <button
              aria-label="Close chatbot"
              className="ml-3 rounded-lg p-2 text-[#78716C] transition hover:bg-[#F0E9DC] hover:text-[#292524] active:scale-[0.98]"
              onClick={() => setIsOpen(false)}
              type="button"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </header>

          <div
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
            role="log"
          >
            {messages.map((message, index) => (
              <div
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                key={`${index}-${message.role}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    message.role === 'user'
                      ? 'rounded-br-md bg-[#8B4513] text-white'
                      : `rounded-bl-md border border-[#E3D8C8] bg-[#F0E9DC] text-[#292524] ${
                          message.isError ? 'text-[#B91C1C]' : ''
                        }`
                  }`}
                >
                  <p className="whitespace-pre-wrap">{message.text}</p>
                  {message.note && (
                    <p className="mt-1.5 text-[11px] text-[#78716C]">{message.note}</p>
                  )}
                </div>
              </div>
            ))}

            {messages.length === 1 && !asking && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-medium text-[#78716C]">Try asking</p>
                {promptChips.map((prompt) => (
                  <button
                    className="block w-full rounded-xl border border-[#E3D8C8] bg-white px-3 py-2 text-left text-xs text-[#292524] transition hover:border-[#8B4513] hover:bg-[#F0E9DC] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={asking}
                    key={prompt}
                    onClick={() => sendQuestion(prompt)}
                    type="button"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {asking && (
              <p className="text-xs text-[#78716C]" role="status">
                Thinking...
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            className="flex shrink-0 items-center gap-2 border-t border-[#E3D8C8] bg-[#FFFCF5] p-3"
            onSubmit={(event) => {
              event.preventDefault();
              sendQuestion(question);
            }}
          >
            <input
              aria-label="Ask Kottravai AI a question"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-xl border border-[#E3D8C8] bg-white px-3.5 py-3 text-sm text-[#292524] outline-none placeholder:text-[#78716C] focus:border-[#8B4513] focus:ring-2 focus:ring-[#8B4513]/20"
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question..."
              ref={inputRef}
              type="text"
              value={question}
            />
            <button
              aria-label="Send question"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#8B4513] text-white transition hover:bg-[#A35A23] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
              disabled={!question.trim() || asking}
              type="submit"
            >
              <Send aria-hidden="true" className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      {!isOpen && (
        <button
          aria-expanded={false}
          aria-label="Open Kottravai AI chatbot"
          className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-[#8B4513] text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#73380E] active:translate-y-0 active:scale-[0.97] sm:right-6 sm:bottom-6"
          onClick={() => setIsOpen(true)}
          type="button"
        >
          <MessageCircle aria-hidden="true" className="h-5 w-5" />
        </button>
      )}
    </>
    </TranslationTree>
  );
}
