// Arithmetic for the assistant: models are bad at it. Understands + - * / ^ ( ) and %, where 18% is 0.18.
// It reads the text by itself and never runs it as code.
export const calculate = (expression) => {
  if (/\d\s+[\d.]/.test(expression)) throw new Error('Two numbers have no sign between them');
  const text = String(expression ?? '').replace(/[₹,\s]/g, '').replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/[−–]/g, '-');
  if (!text || text.length > 300) throw new Error('expression must be a short sum such as (1200+350)/3');
  let at = 0;
  const wrong = () => new Error(`"${String(expression).slice(0, 60)}" is not a sum. Only numbers and + - * / ^ ( ) % are possible`);
  const take = (sign) => (text[at] === sign ? Boolean(at += 1) : false);

  const single = () => {
    if (take('-')) return -power();
    if (take('+')) return power();
    let value;
    if (take('(')) {
      value = sum();
      if (!take(')')) throw wrong();
    } else {
      const [digits] = /^(\d+\.?\d*|\.\d+)/.exec(text.slice(at)) || [];
      if (!digits) throw wrong();
      at += digits.length;
      value = Number(digits);
    }
    while (take('%')) value /= 100;
    return value;
  };
  const power = () => {
    const base = single();
    return take('^') ? base ** power() : base;
  };
  const product = () => {
    let value = power();
    for (;;) {
      if (take('*')) value *= power();
      else if (take('/')) value /= power();
      else return value;
    }
  };
  const sum = () => {
    let value = product();
    for (;;) {
      if (take('+')) value += product();
      else if (take('-')) value -= product();
      else return value;
    }
  };

  const value = sum();
  if (at < text.length) throw wrong();
  if (!Number.isFinite(value)) throw new Error('This has no result, such as a division by 0');
  return Math.round(value * 10000) / 10000;
};
