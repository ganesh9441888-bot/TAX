import React, { useEffect, useRef, useState } from 'react';
import { Bot, Loader2, LogIn, Send, Trash2, User } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { SafeMarkdown } from '../components/SafeMarkdown.tsx';
import { formatDateTime } from '../lib/formatters.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  message: string;
  contextFy: string;
  createdAt: string;
}

const STARTER_QUESTIONS = [
  'Which tax regime is better for me and why?',
  'How can I reduce my income tax this year?',
  'What deductions can I claim under Section 80C, 80D, and NPS?',
  'How much monthly TDS should I plan for?',
  'How can I structure my tax-saving investments?',
];

export function AssistantPage() {
  const { user, financialYear, comparison, openAuthModal, notify } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }
    let active = true;
    setLoadingHistory(true);
    apiRequest<{ messages: ChatMessage[] }>('/api/chat/history')
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || sending) return;
    if (!user) {
      openAuthModal('login');
      return;
    }

    setError('');
    setSending(true);
    setInput('');

    // Optimistically display user message
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        role: 'user',
        message: trimmed,
        contextFy: financialYear,
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      const res = await apiRequest<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>(
        '/api/chat',
        {
          method: 'POST',
          body: JSON.stringify({ message: trimmed, financialYear }),
        }
      );
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInput(trimmed);
      setError(err instanceof Error ? err.message : 'Unable to reach AI Tax Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (!user || messages.length === 0) return;
    try {
      await apiRequest('/api/chat/history', { method: 'DELETE' });
      setMessages([]);
      notify('Conversation cleared.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to clear history.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Grounded in your FY {financialYear} calculation · Recommended:{' '}
            {comparison.recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'}
          </p>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mt-1">
            AI Tax Assistant
          </h2>
        </div>
        {user && messages.length > 0 && (
          <button
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Chat
          </button>
        )}
      </div>

      {/* Main Chat Container */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col h-[calc(100vh-250px)] min-h-[480px] overflow-hidden">
        {!user ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mb-4">
              <Bot className="w-6 h-6" />
            </div>
            <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-white">
              Sign in to chat with your AI Tax Assistant
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-2">
              Your assistant reads your saved FY {financialYear} income, exemptions, and deductions to give tailored Indian tax-planning answers and saves chat history in your account.
            </p>
            <button
              onClick={() => openAuthModal('login')}
              className="mt-5 inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              <LogIn className="w-4 h-4" />
              Sign In or Try Sample Account
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {loadingHistory ? (
                <div className="flex items-center justify-center h-full text-sm text-slate-500 dark:text-slate-400 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading conversation…
                </div>
              ) : messages.length === 0 ? (
                <div className="max-w-xl mx-auto py-8 text-center space-y-5">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                      Ask anything about your FY {financialYear} tax plan
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Answers automatically incorporate your entered salary, deductions, and regime comparison.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {STARTER_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        onClick={() => sendMessage(q)}
                        className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-blue-400 dark:hover:border-blue-600 text-xs text-slate-700 dark:text-slate-200 transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] rounded-xl px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                      ) : (
                        <SafeMarkdown content={msg.message} />
                      )}
                      <p
                        className={`text-[10px] mt-2 ${
                          msg.role === 'user' ? 'text-blue-100/80' : 'text-slate-400'
                        }`}
                      >
                        FY {msg.contextFy} · {formatDateTime(msg.createdAt)}
                      </p>
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                ))
              )}

              {sending && (
                <div className="flex gap-3 items-center text-xs text-slate-500 dark:text-slate-400">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </div>
                  <span>Analyzing your FY {financialYear} tax profile…</span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {messages.length > 0 && (
              <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex gap-2 overflow-x-auto">
                {STARTER_QUESTIONS.slice(0, 3).map((q) => (
                  <button
                    key={q}
                    disabled={sending}
                    onClick={() => sendMessage(q)}
                    className="px-3 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask e.g. How can I reduce my tax under the Old vs New Regime?"
                disabled={sending}
                className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-medium whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </>
        )}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Disclaimer: Responses generated by the AI Tax Assistant are for informational and educational tax-planning purposes only and do not constitute certified legal or Chartered Accountant advice. Verify final tax positions against official Income Tax Department notifications.
      </p>
    </div>
  );
}
