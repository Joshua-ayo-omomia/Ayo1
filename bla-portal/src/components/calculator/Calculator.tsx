'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import { Delete } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardTitle } from '@/components/ui';
import {
  HISTORY_STORAGE_KEY,
  MAX_HISTORY,
  calculatorReducer,
  evaluateExpression,
  initialCalculatorState,
  type CalculatorAction,
  type HistoryEntry,
} from '@/lib/calculator';

interface KeyButtonProps {
  label: React.ReactNode;
  onClick: () => void;
  variant?: 'default' | 'function' | 'operator' | 'equals';
  ariaLabel?: string;
}

function KeyButton({ label, onClick, variant = 'default', ariaLabel }: KeyButtonProps) {
  return (
    <button
      type='button'
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        'flex min-h-[56px] items-center justify-center rounded-[6px] border font-medium',
        'transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2',
        'active:scale-[0.97] motion-reduce:transform-none',
        variant === 'default' && 'border-border bg-white text-[19px] text-primary hover:bg-surface',
        variant === 'function' && 'border-border bg-surface text-base text-primary hover:border-[#cfd7df]',
        variant === 'operator' && 'border-border bg-white text-[22px] text-accent hover:bg-surface',
        variant === 'equals' && 'border-golden bg-golden text-2xl text-white hover:bg-[#c4940f]'
      )}
    >
      {label}
    </button>
  );
}

function parseStoredHistory(raw: string | null): HistoryEntry[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter(
      (item): item is HistoryEntry =>
        !!item &&
        typeof (item as HistoryEntry).expression === 'string' &&
        typeof (item as HistoryEntry).result === 'string'
    );
    return valid.slice(0, MAX_HISTORY);
  } catch {
    return null;
  }
}

const digitKeys = ['7', '8', '9'];

const keyRows: Array<Array<{ label: string; action: CalculatorAction; variant?: KeyButtonProps['variant']; ariaLabel?: string }>> = [
  [
    { label: '7', action: { type: 'digit', digit: '7' } },
    { label: '8', action: { type: 'digit', digit: '8' } },
    { label: '9', action: { type: 'digit', digit: '9' } },
    { label: '÷', action: { type: 'operator', operator: '÷' }, variant: 'operator', ariaLabel: 'Divide' },
  ],
  [
    { label: '4', action: { type: 'digit', digit: '4' } },
    { label: '5', action: { type: 'digit', digit: '5' } },
    { label: '6', action: { type: 'digit', digit: '6' } },
    { label: '×', action: { type: 'operator', operator: '×' }, variant: 'operator', ariaLabel: 'Multiply' },
  ],
  [
    { label: '1', action: { type: 'digit', digit: '1' } },
    { label: '2', action: { type: 'digit', digit: '2' } },
    { label: '3', action: { type: 'digit', digit: '3' } },
    { label: '−', action: { type: 'operator', operator: '−' }, variant: 'operator', ariaLabel: 'Subtract' },
  ],
];

export function Calculator() {
  const [state, dispatch] = useReducer(calculatorReducer, initialCalculatorState);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  useEffect(() => {
    const stored = parseStoredHistory(window.localStorage.getItem(HISTORY_STORAGE_KEY));
    if (stored) dispatch({ type: 'hydrateHistory', history: stored });
    setHistoryLoaded(true);
  }, []);

  useEffect(() => {
    if (!historyLoaded) return;
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(state.history));
    } catch {
      // Storage can be unavailable (private mode); history still works for this session.
    }
  }, [state.history, historyLoaded]);

  const press = useCallback((action: CalculatorAction) => dispatch(action), []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      const key = event.key;

      if (/^[0-9]$/.test(key)) {
        event.preventDefault();
        press({ type: 'digit', digit: key });
        return;
      }

      const keyMap: Record<string, CalculatorAction> = {
        '.': { type: 'decimal' },
        ',': { type: 'decimal' },
        '+': { type: 'operator', operator: '+' },
        '-': { type: 'operator', operator: '−' },
        '*': { type: 'operator', operator: '×' },
        x: { type: 'operator', operator: '×' },
        X: { type: 'operator', operator: '×' },
        '/': { type: 'operator', operator: '÷' },
        '^': { type: 'operator', operator: '^' },
        '%': { type: 'percent' },
        '(': { type: 'openParen' },
        ')': { type: 'closeParen' },
        r: { type: 'sqrt' },
        R: { type: 'sqrt' },
        q: { type: 'square' },
        Q: { type: 'square' },
        n: { type: 'toggleSign' },
        N: { type: 'toggleSign' },
        Backspace: { type: 'backspace' },
        Delete: { type: 'clear' },
        Escape: { type: 'clear' },
        c: { type: 'clear' },
        C: { type: 'clear' },
      };

      if (key === 'Enter' || key === '=') {
        if (target?.tagName === 'BUTTON') return;
        event.preventDefault();
        press({ type: 'equals' });
        return;
      }

      const action = keyMap[key];
      if (action) {
        event.preventDefault();
        press(action);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [press]);

  const preview =
    state.error || state.result !== null || !state.expression
      ? null
      : evaluateExpression(state.expression);

  let resultText = '0';
  let resultTone: 'placeholder' | 'result' | 'preview' | 'error' = 'placeholder';

  if (state.error) {
    resultText = state.error;
    resultTone = 'error';
  } else if (state.result !== null) {
    resultText = state.result;
    resultTone = 'result';
  } else if (state.expression && preview?.ok) {
    resultText = `= ${preview.formatted}`;
    resultTone = 'preview';
  }

  return (
    <div className='grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)] lg:items-start'>
      <Card className='p-6' aria-label='Calculator'>
        <div
          className='mb-5 flex min-h-[132px] flex-col justify-between overflow-hidden rounded-[8px] border border-border bg-surface px-6 py-5 text-right'
          aria-live='polite'
        >
          <div
            className='min-h-[24px] whitespace-pre-wrap break-words text-base text-text-muted'
            aria-label='Current expression'
          >
            {state.expression}
          </div>
          <div
            role='status'
            aria-atomic='true'
            className={cn(
              'whitespace-pre-wrap break-words font-semibold tracking-[-0.5px]',
              (resultTone === 'result' || resultTone === 'placeholder' || resultTone === 'preview') &&
                'text-[40px] leading-[1.15]',
              resultTone === 'result' && 'text-primary',
              resultTone === 'placeholder' && 'text-text-muted',
              resultTone === 'preview' && 'text-accent',
              resultTone === 'error' && 'text-xl font-medium tracking-normal text-error'
            )}
          >
            {resultText}
          </div>
        </div>

        <div className='grid grid-cols-5 gap-2.5' role='group' aria-label='Calculator keys'>
          <KeyButton label='AC' variant='function' ariaLabel='Clear all' onClick={() => press({ type: 'clear' })} />
          <KeyButton
            label={<Delete className='h-5 w-5' aria-hidden='true' />}
            variant='function'
            ariaLabel='Backspace'
            onClick={() => press({ type: 'backspace' })}
          />
          <KeyButton label='(' variant='function' ariaLabel='Open parenthesis' onClick={() => press({ type: 'openParen' })} />
          <KeyButton label=')' variant='function' ariaLabel='Close parenthesis' onClick={() => press({ type: 'closeParen' })} />
          <KeyButton label='%' variant='function' ariaLabel='Percent' onClick={() => press({ type: 'percent' })} />

          <KeyButton label='√' variant='function' ariaLabel='Square root' onClick={() => press({ type: 'sqrt' })} />
          {keyRows[0].map((key) => (
            <KeyButton key={key.label} label={key.label} variant={key.variant} ariaLabel={key.ariaLabel} onClick={() => press(key.action)} />
          ))}

          <KeyButton label='x²' variant='function' ariaLabel='Square' onClick={() => press({ type: 'square' })} />
          {keyRows[1].map((key) => (
            <KeyButton key={key.label} label={key.label} variant={key.variant} ariaLabel={key.ariaLabel} onClick={() => press(key.action)} />
          ))}

          <KeyButton label='xʸ' variant='function' ariaLabel='Power' onClick={() => press({ type: 'operator', operator: '^' })} />
          {keyRows[2].map((key) => (
            <KeyButton key={key.label} label={key.label} variant={key.variant} ariaLabel={key.ariaLabel} onClick={() => press(key.action)} />
          ))}

          <KeyButton label='+/−' variant='function' ariaLabel='Toggle sign' onClick={() => press({ type: 'toggleSign' })} />
          <KeyButton label='0' onClick={() => press({ type: 'digit', digit: '0' })} />
          <KeyButton label='.' ariaLabel='Decimal point' onClick={() => press({ type: 'decimal' })} />
          <KeyButton label='=' variant='equals' ariaLabel='Equals' onClick={() => press({ type: 'equals' })} />
          <KeyButton label='+' variant='operator' ariaLabel='Add' onClick={() => press({ type: 'operator', operator: '+' })} />
        </div>
      </Card>

      <div className='flex flex-col gap-6'>
        <Card className='p-5' aria-label='Calculation history'>
          <div className='mb-3 flex items-center justify-between'>
            <CardTitle className='text-sm font-semibold uppercase tracking-[1px] text-text-muted'>History</CardTitle>
            <button
              type='button'
              onClick={() => press({ type: 'clearHistory' })}
              disabled={state.history.length === 0}
              className='rounded px-1.5 py-1 text-[13px] text-accent transition-colors hover:underline disabled:cursor-default disabled:text-text-muted disabled:no-underline focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2'
            >
              Clear history
            </button>
          </div>

          {state.history.length === 0 ? (
            <p className='m-0 py-4 text-sm text-text-muted'>Your recent calculations will appear here.</p>
          ) : (
            <ul className='m-0 flex max-h-[320px] list-none flex-col gap-2 overflow-y-auto p-0'>
              {state.history.map((entry) => (
                <li key={`${entry.expression}-${entry.result}`}>
                  <button
                    type='button'
                    onClick={() => press({ type: 'restoreHistory', expression: entry.expression, result: entry.result })}
                    aria-label={`Restore ${entry.expression} equals ${entry.result}`}
                    className='flex w-full flex-col gap-0.5 rounded-[6px] border border-border bg-white px-3 py-2.5 text-left transition-colors hover:bg-surface focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2'
                  >
                    <span className='break-words text-[13px] text-text-muted'>{entry.expression} =</span>
                    <span className='break-words text-base font-semibold text-primary'>{entry.result}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className='p-5' aria-label='Keyboard shortcuts'>
          <div className='mb-3 flex items-center justify-between'>
            <CardTitle className='text-sm font-semibold uppercase tracking-[1px] text-text-muted'>Keyboard</CardTitle>
          </div>
          <ul className='m-0 flex list-none flex-col gap-2.5 p-0 text-sm text-text-secondary'>
            <li className='flex items-center justify-between gap-3'>
              <span>Numbers and operators</span>
              <kbd className='whitespace-nowrap rounded border border-b-2 border-border bg-surface px-1.5 py-0.5 font-mono text-xs'>0–9 + − * /</kbd>
            </li>
            <li className='flex items-center justify-between gap-3'>
              <span>Calculate</span>
              <kbd className='whitespace-nowrap rounded border border-b-2 border-border bg-surface px-1.5 py-0.5 font-mono text-xs'>Enter</kbd>
            </li>
            <li className='flex items-center justify-between gap-3'>
              <span>Delete last character</span>
              <kbd className='whitespace-nowrap rounded border border-b-2 border-border bg-surface px-1.5 py-0.5 font-mono text-xs'>Backspace</kbd>
            </li>
            <li className='flex items-center justify-between gap-3'>
              <span>Clear everything</span>
              <kbd className='whitespace-nowrap rounded border border-b-2 border-border bg-surface px-1.5 py-0.5 font-mono text-xs'>Esc</kbd>
            </li>
            <li className='flex items-center justify-between gap-3'>
              <span>Parentheses</span>
              <kbd className='whitespace-nowrap rounded border border-b-2 border-border bg-surface px-1.5 py-0.5 font-mono text-xs'>( )</kbd>
            </li>
            <li className='flex items-center justify-between gap-3'>
              <span>Percent</span>
              <kbd className='whitespace-nowrap rounded border border-b-2 border-border bg-surface px-1.5 py-0.5 font-mono text-xs'>%</kbd>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
