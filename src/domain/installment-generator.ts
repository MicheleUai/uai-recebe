export interface InstallmentInput {
  /** Valor a parcelar em centavos; em vendas com entrada, fornecer o saldo financiado. */
  readonly totalCents: number;
  readonly installmentCount: number;
  /** Data de calendário do negócio, no formato YYYY-MM-DD, sem horário ou conversão UTC. */
  readonly firstDueDate: string;
}

export interface Installment {
  number: number;
  amountCents: number;
  dueDate: string;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leapYear = year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
    return leapYear ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function parseCalendarDate(firstDueDate: string) {
  if (
    typeof firstDueDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate) ||
    firstDueDate.length !== 10
  ) {
    throw new RangeError(
      'O primeiro vencimento deve usar o formato YYYY-MM-DD.',
    );
  }
  const [year, month, day] = firstDueDate.split('-').map(Number);
  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month)
  ) {
    throw new RangeError('O primeiro vencimento deve ser uma data válida.');
  }
  return { year, month, day };
}

/**
 * Gera um plano mensal sem juros, sem efeitos colaterais ou dependência de fuso do host.
 * Divide o total por divisão inteira e adiciona um centavo às primeiras
 * totalCents % installmentCount parcelas (RN-03), preservando a soma exata.
 * Exemplo: 10000 centavos / 3 resulta em [3334, 3333, 3333].
 * Aceita anos de 0001 a 9999 e rejeita planos que ultrapassem esse intervalo.
 * @throws RangeError quando valores, quantidade ou datas são inválidos.
 */
export function generateInstallments(input: InstallmentInput): Installment[] {
  const { totalCents, installmentCount, firstDueDate } = input;
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
    throw new RangeError(
      'O valor deve ser um inteiro positivo e seguro em centavos.',
    );
  }
  if (!Number.isSafeInteger(installmentCount) || installmentCount <= 0) {
    throw new RangeError(
      'A quantidade de parcelas deve ser um inteiro positivo e seguro.',
    );
  }
  if (installmentCount > totalCents) {
    throw new RangeError('Cada parcela deve ter pelo menos um centavo.');
  }
  const { year, month, day } = parseCalendarDate(firstDueDate);
  const firstMonthIndex = (year - 1) * 12 + month - 1;
  if (installmentCount > 9999 * 12 - firstMonthIndex) {
    throw new RangeError('Os vencimentos não podem ultrapassar o ano 9999.');
  }

  // A divisão inteira evita perda de precisão até Number.MAX_SAFE_INTEGER.
  const amount = BigInt(totalCents);
  const count = BigInt(installmentCount);
  const baseCents = Number(amount / count);
  const remainder = Number(amount % count);

  return Array.from({ length: installmentCount }, (_, index) => {
    const monthIndex = firstMonthIndex + index;
    const dueYear = Math.floor(monthIndex / 12) + 1;
    const dueMonth = (monthIndex % 12) + 1;
    const dueDay = Math.min(day, daysInMonth(dueYear, dueMonth));
    const dueDate = `${String(dueYear).padStart(4, '0')}-${String(dueMonth).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
    return {
      number: index + 1,
      amountCents: baseCents + (index < remainder ? 1 : 0),
      dueDate,
    };
  });
}
