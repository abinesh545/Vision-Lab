import { useMemo, useState } from 'react';
import type { QuizQuestion } from '../content/types';
import { actions } from '../store/store';
import { Markdown } from './Markdown';

export function Quiz({ questions, storageKey, title = 'Knowledge quiz', shuffle = false }: { questions: QuizQuestion[]; storageKey: string; title?: string; shuffle?: boolean }) {
  const order = useMemo(() => {
    const idx = questions.map((_, i) => i);
    if (shuffle) for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return idx;
  }, [questions, shuffle]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const score = order.filter((i) => answers[i] === questions[i].answer).length;
  if (!questions.length) return null;
  return (
    <div className="card p-4" data-testid="quiz">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        {submitted && (
          <span className={`text-sm font-semibold ${score / questions.length >= 0.7 ? 'text-emerald-600' : 'text-amber-600'}`}>
            Score: {score}/{questions.length}
          </span>
        )}
      </div>
      <ol className="space-y-4">
        {order.map((qi, n) => {
          const q = questions[qi];
          return (
            <li key={qi}>
              <fieldset>
                <legend className="mb-1 text-sm font-medium">
                  {n + 1}. <Markdown className="inline [&_p]:inline">{q.q}</Markdown>
                </legend>
                <div className="space-y-1">
                  {q.options.map((o, oi) => {
                    const chosen = answers[qi] === oi;
                    const correct = submitted && oi === q.answer;
                    const wrong = submitted && chosen && oi !== q.answer;
                    return (
                      <label key={oi} className={`flex cursor-pointer items-start gap-2 rounded border px-2 py-1 text-sm ${correct ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' : wrong ? 'border-red-500 bg-red-50 dark:bg-red-950/40' : 'border-slate-200 dark:border-slate-800'}`}>
                        <input type="radio" name={`${storageKey}-${qi}`} className="mt-1 accent-sky-600" checked={chosen} disabled={submitted} onChange={() => setAnswers((a) => ({ ...a, [qi]: oi }))} />
                        <Markdown className="[&_p]:m-0">{o}</Markdown>
                      </label>
                    );
                  })}
                </div>
                {submitted && (
                  <div className="mt-1 rounded bg-slate-50 px-2 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <Markdown className="[&_p]:m-0">{q.explanation}</Markdown>
                  </div>
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex gap-2">
        {!submitted ? (
          <button
            className="btn-primary"
            disabled={Object.keys(answers).length === 0}
            onClick={() => {
              setSubmitted(true);
              actions.recordQuiz(storageKey, order.filter((i) => answers[i] === questions[i].answer).length, questions.length);
            }}
          >
            Submit answers
          </button>
        ) : (
          <button
            className="btn"
            onClick={() => {
              setAnswers({});
              setSubmitted(false);
            }}
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
