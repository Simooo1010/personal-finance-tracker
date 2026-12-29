// Helper to tokenize math expressions safely
const tokenize = (str: string): string[] => {
  const tokens: string[] = []
  let i = 0
  while (i < str.length) {
    const char = str[i]
    if (char === ' ') {
      i++
      continue
    }
    if ('+-*/()'.includes(char)) {
      tokens.push(char)
      i++
    } else if (/[0-9.]/.test(char)) {
      let num = ''
      while (i < str.length && /[0-9.]/.test(str[i])) {
        num += str[i]
        i++
      }
      tokens.push(num)
    } else {
      i++
    }
  }
  return tokens
}

// Helper to pre-process tokens for unary operators (e.g., -5 becomes 0 - 5)
const preprocessTokens = (tokens: string[]): string[] => {
  const result: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (token === '-' || token === '+') {
      const isUnary = i === 0 || ['+', '-', '*', '/', '('].includes(tokens[i - 1])
      if (isUnary) {
        result.push('0')
      }
    }
    result.push(token)
  }
  return result
}

// Shunting-yard algorithm to evaluate RPN
const evaluateRPN = (tokens: string[]): number | null => {
  const queue: string[] = []
  const stack: string[] = []
  const precedence: Record<string, number> = {
    '+': 1, '-': 1,
    '*': 2, '/': 2
  }

  for (const token of tokens) {
    if (!isNaN(parseFloat(token))) {
      queue.push(token)
    } else if (token in precedence) {
      while (
        stack.length > 0 &&
        stack[stack.length - 1] !== '(' &&
        precedence[stack[stack.length - 1]] >= precedence[token]
      ) {
        queue.push(stack.pop()!)
      }
      stack.push(token)
    } else if (token === '(') {
      stack.push(token)
    } else if (token === ')') {
      while (stack.length > 0 && stack[stack.length - 1] !== '(') {
        queue.push(stack.pop()!)
      }
      if (stack.length === 0) return null // mismatched parenthesis
      stack.pop() // pop '('
    }
  }

  while (stack.length > 0) {
    const op = stack.pop()!
    if (op === '(' || op === ')') return null
    queue.push(op)
  }

  const evalStack: number[] = []
  for (const token of queue) {
    if (!isNaN(parseFloat(token))) {
      evalStack.push(parseFloat(token))
    } else {
      if (evalStack.length < 2) return null
      const b = evalStack.pop()!
      const a = evalStack.pop()!
      switch (token) {
        case '+': evalStack.push(a + b); break
        case '-': evalStack.push(a - b); break
        case '*': evalStack.push(a * b); break
        case '/': 
          if (b === 0) return null
          evalStack.push(a / b)
          break
      }
    }
  }

  if (evalStack.length !== 1) return null
  return evalStack[0]
}

export const safeEval = (expr: string): number | null => {
  try {
    const clean = expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/,/g, '.')
    const tokens = tokenize(clean)
    const processed = preprocessTokens(tokens)
    return evaluateRPN(processed)
  } catch {
    return null
  }
}


const OPERATORS = ['+', '-', '×', '÷']
const lastNumber = (formula: string) => formula.split(/[+\-×÷()\s]/).pop() ?? ''

/** What the formula becomes after one key. Keys: digits , + - × ÷ ( ) C ⌫ = */
export function pressKey(formula: string, key: string): string {
  if (key === 'C') return ''
  if (key === '⌫') return formula.slice(0, -1)
  if (key === '=') {
    const value = safeEval(formula)
    return value === null ? formula : toFormula(value)
  }
  if (key === ',') {
    const last = lastNumber(formula)
    if (last.includes(',')) return formula
    return formula + (last === '' ? '0,' : ',')
  }
  if (OPERATORS.includes(key)) {
    if (formula === '') return key === '-' ? '-' : ''
    if (formula === '-') return formula
    // A second operator replaces the first.
    return (OPERATORS.includes(formula.slice(-1)) ? formula.slice(0, -1) : formula) + key
  }
  if (/\d/.test(key)) {
    const last = lastNumber(formula)
    // Cents stop at two digits; a lone zero is replaced.
    if (/,\d{2}$/.test(last)) return formula
    if (last === '0') return formula.slice(0, -1) + key
  }
  return formula + key
}

export const toFormula = (value: number) => String(Math.round(value * 100) / 100).replace('.', ',')
export const isCalculation = (formula: string) => /.[+\-×÷]|[()]/.test(formula)

/** Amount in euros, or null when the formula is empty, unfinished or not a payable amount. */
export function formulaAmount(formula: string): number | null {
  const value = safeEval(formula)
  if (value === null || !Number.isFinite(value)) return null
  const rounded = Math.round(value * 100) / 100
  return rounded > 0 ? rounded : null
}
