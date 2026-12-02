import { describe, expect, it } from 'vitest';
import { generateInstallments } from './installment-generator';

const validInput = {
  totalCents: 10000,
  installmentCount: 3,
  firstDueDate: '2027-01-31',
};

describe('generateInstallments', () => {
  it('distribui o resto desde a primeira parcela e retoma o dia original', () => {
    expect(generateInstallments(validInput)).toEqual([
      { number: 1, amountCents: 3334, dueDate: '2027-01-31' },
      { number: 2, amountCents: 3333, dueDate: '2027-02-28' },
      { number: 3, amountCents: 3333, dueDate: '2027-03-31' },
    ]);
  });

  it.each([
    [100, 3, [34, 33, 33]],
    [101, 3, [34, 34, 33]],
    [11000, 3, [3667, 3667, 3666]],
    [10000, 2, [5000, 5000]],
    [1, 1, [1]],
    [3, 3, [1, 1, 1]],
    [5997, 1, [5997]],
  ])(
    'divide %i centavos em %i parcelas',
    (totalCents, installmentCount, amounts) => {
      const plan = generateInstallments({
        ...validInput,
        totalCents,
        installmentCount,
      });
      expect(plan.map((item) => item.amountCents)).toEqual(amounts);
      expect(plan.reduce((sum, item) => sum + item.amountCents, 0)).toBe(
        totalCents,
      );
    },
  );

  it('preserva a soma e os inteiros no limite seguro de precisão', () => {
    const plan = generateInstallments({
      ...validInput,
      totalCents: Number.MAX_SAFE_INTEGER,
    });
    expect(plan.map((item) => item.amountCents)).toEqual([
      3002399751580331, 3002399751580330, 3002399751580330,
    ]);
    expect(plan.reduce((sum, item) => sum + BigInt(item.amountCents), 0n)).toBe(
      BigInt(Number.MAX_SAFE_INTEGER),
    );
  });

  it('mantém soma, ordem e diferença máxima de um centavo para várias divisões', () => {
    for (let totalCents = 1; totalCents <= 100; totalCents++) {
      for (
        let installmentCount = 1;
        installmentCount <= Math.min(totalCents, 12);
        installmentCount++
      ) {
        const plan = generateInstallments({
          ...validInput,
          totalCents,
          installmentCount,
        });
        expect(plan).toHaveLength(installmentCount);
        expect(plan.reduce((sum, item) => sum + item.amountCents, 0)).toBe(
          totalCents,
        );
        expect(
          plan.every(
            (item) =>
              Number.isSafeInteger(item.amountCents) && item.amountCents > 0,
          ),
        ).toBe(true);
        expect(
          plan[0].amountCents - plan[plan.length - 1].amountCents,
        ).toBeLessThanOrEqual(1);
        for (let i = 1; i < plan.length; i++) {
          expect(plan[i - 1].amountCents).toBeGreaterThanOrEqual(
            plan[i].amountCents,
          );
          expect(plan[i - 1].dueDate < plan[i].dueDate).toBe(true);
        }
      }
    }
  });

  it.each([
    ['2028-01-31', ['2028-01-31', '2028-02-29', '2028-03-31']],
    ['2000-01-31', ['2000-01-31', '2000-02-29', '2000-03-31']],
    ['2100-01-31', ['2100-01-31', '2100-02-28', '2100-03-31']],
    ['2027-12-31', ['2027-12-31', '2028-01-31', '2028-02-29']],
    ['2027-03-31', ['2027-03-31', '2027-04-30', '2027-05-31']],
    ['2028-02-29', ['2028-02-29', '2028-03-29', '2028-04-29']],
    ['2027-02-28', ['2027-02-28', '2027-03-28', '2027-04-28']],
    ['2027-01-30', ['2027-01-30', '2027-02-28', '2027-03-30']],
    ['2027-01-15', ['2027-01-15', '2027-02-15', '2027-03-15']],
    ['0001-01-31', ['0001-01-31', '0001-02-28', '0001-03-31']],
  ])('calcula meses de calendário a partir de %s', (firstDueDate, dates) => {
    expect(
      generateInstallments({ ...validInput, firstDueDate }).map(
        (item) => item.dueDate,
      ),
    ).toEqual(dates);
  });

  it.each([
    0,
    -1,
    1.005,
    100.5,
    NaN,
    Infinity,
    -Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ])('rejeita valor inválido: %s', (totalCents) => {
    expect(() => generateInstallments({ ...validInput, totalCents })).toThrow(
      RangeError,
    );
  });

  it.each([0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejeita quantidade inválida: %s',
    (installmentCount) => {
      expect(() =>
        generateInstallments({ ...validInput, installmentCount }),
      ).toThrow(RangeError);
    },
  );

  it('rejeita parcelas menores que um centavo', () => {
    expect(() =>
      generateInstallments({ ...validInput, totalCents: 2 }),
    ).toThrow(RangeError);
  });

  it.each([
    '',
    '31/01/2027',
    '2027-1-31',
    '2027-01-1',
    '2027-01-31T00:00:00Z',
    ' 2027-01-31',
    '2027-01-31\n',
    '2027-02-29',
    '2100-02-29',
    '2027-04-31',
    '2027-00-10',
    '2027-13-10',
    '2027-01-00',
    '2027-01-32',
    '0000-01-01',
    '10000-01-01',
  ])('rejeita data inválida: %s', (firstDueDate) => {
    expect(() => generateInstallments({ ...validInput, firstDueDate })).toThrow(
      RangeError,
    );
  });

  it('rejeita tipos incorretos em tempo de execução sem coerção', () => {
    expect(() =>
      // @ts-expect-error Simula entrada JavaScript sem validação de tipos.
      generateInstallments({ ...validInput, totalCents: '10000' }),
    ).toThrow(RangeError);
    expect(() =>
      // @ts-expect-error Simula entrada JavaScript sem validação de tipos.
      generateInstallments({ ...validInput, installmentCount: '3' }),
    ).toThrow(RangeError);
    expect(() =>
      // @ts-expect-error Simula entrada JavaScript sem validação de tipos.
      generateInstallments({ ...validInput, firstDueDate: null }),
    ).toThrow(RangeError);
  });

  it('aceita o último mês representável e rejeita plano além do ano 9999', () => {
    expect(
      generateInstallments({
        totalCents: 1,
        installmentCount: 1,
        firstDueDate: '9999-12-31',
      }),
    ).toEqual([{ number: 1, amountCents: 1, dueDate: '9999-12-31' }]);
    expect(() =>
      generateInstallments({ ...validInput, firstDueDate: '9999-11-30' }),
    ).toThrow(RangeError);
    expect(() =>
      generateInstallments({
        ...validInput,
        totalCents: Number.MAX_SAFE_INTEGER,
        installmentCount: Number.MAX_SAFE_INTEGER,
      }),
    ).toThrow(RangeError);
  });

  it('não altera a entrada e retorna planos independentes', () => {
    const input = Object.freeze({ ...validInput });
    const first = generateInstallments(input);
    first[0].amountCents = 1;
    expect(generateInstallments(input)[0].amountCents).toBe(3334);
    expect(input).toEqual(validInput);
  });
});
