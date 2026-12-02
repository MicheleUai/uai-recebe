/// <reference types="emscripten" />
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

let db: PGlite;
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const tables = [
  'customers',
  'products',
  'sales',
  'sale_items',
  'installments',
  'payments',
  'financial_events',
] as const;
const financial = tables.slice(2);
const id = (prefix: number, owner = 'a') =>
  `${prefix.toString().padStart(8, '0')}-0000-4000-8000-${owner.repeat(12)}`;

// Only the Auth SQL contract is emulated. These roles do not bypass RLS.
// This does NOT emulate JWT verification, GoTrue or PostgREST.
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');
  `);
  const migration = readFileSync(
    'supabase/migrations/202612020001_initial_schema.sql',
    'utf8',
  );
  await db.exec(migration);
  for (const [owner, suffix] of [
    [A, 'a'],
    [B, 'b'],
  ]) {
    await db.query(
      'insert into customers(id, owner_id, name, phone) values ($1,$2,$3,$4)',
      [id(1, suffix), owner, 'Cliente fictício', '+5511999999999'],
    );
    await db.query(
      'insert into products(id, owner_id, name, price_cents) values ($1,$2,$3,10000)',
      [id(2, suffix), owner, 'Produto fictício'],
    );
    await db.query(
      `insert into sales(id, owner_id, customer_id, customer_name, customer_phone, kind, total_cents, sold_on)
      values ($1,$2,$3,'Cliente fictício','+5511999999999','installment',10000,'2026-12-01')`,
      [id(3, suffix), owner, id(1, suffix)],
    );
    await db.query(
      `insert into sale_items(id, owner_id, sale_id, product_id, product_name, quantity, unit_price_cents)
      values ($1,$2,$3,$4,'Produto fictício',1,10000)`,
      [id(4, suffix), owner, id(3, suffix), id(2, suffix)],
    );
    await db.query(
      `insert into installments(id, owner_id, sale_id, number, original_amount_cents, amount_cents, original_due_on, due_on)
      values ($1,$2,$3,1,10000,10000,'2027-01-31','2027-01-31')`,
      [id(5, suffix), owner, id(3, suffix)],
    );
    await db.query(
      `insert into payments(id, owner_id, sale_id, installment_id, kind, amount_cents, paid_on, idempotency_key)
      values ($1,$2,$3,$4,'installment',2499,'2026-12-01',$5)`,
      [id(6, suffix), owner, id(3, suffix), id(5, suffix), id(8, suffix)],
    );
    await db.query(
      `insert into financial_events(id, owner_id, actor_id, sale_id, event_type, details)
      values ($1,$2,$2,$3,'payment_recorded','{}')`,
      [id(7, suffix), owner, id(3, suffix)],
    );
  }
}, 60000);
beforeEach(async () => {
  await db.exec('begin');
});
afterEach(async () => {
  await db.exec('rollback');
});
afterAll(async () => {
  await db?.close();
});

async function asUser(owner: string) {
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
    owner,
  ]);
  await db.exec('set local role authenticated');
}
async function rejectsSql(sql: string, params: unknown[], code: string) {
  await db.exec('savepoint invalid_input');
  try {
    await expect(db.query(sql, params)).rejects.toMatchObject({ code });
  } finally {
    await db.exec(
      'rollback to savepoint invalid_input; release savepoint invalid_input',
    );
  }
}

describe('migração e isolamento PostgreSQL', () => {
  it('habilita e força RLS em todas as tabelas públicas', async () => {
    const result = await db.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      "select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname",
    );
    expect(result.rows.map((row) => row.relname).sort()).toEqual(
      [...tables].sort(),
    );
    expect(
      result.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity),
    ).toBe(true);
  });

  for (const table of tables) {
    it(`anon não pode consultar ${table}`, async () => {
      await db.exec('set local role anon');
      await rejectsSql(`select * from ${table}`, [], '42501');
    });
    it(`A e B só consultam os próprios registros de ${table}`, async () => {
      for (const owner of [A, B]) {
        await db.exec('reset role');
        await asUser(owner);
        const result = await db.query<{ owner_id: string }>(
          `select owner_id from ${table}`,
        );
        expect(result.rows).toEqual([{ owner_id: owner }]);
      }
    });
    it(`sem identidade não há acesso a ${table}`, async () => {
      await asUser('');
      expect((await db.query(`select * from ${table}`)).rows).toEqual([]);
    });
    it(`não permite apagar histórico de ${table}`, async () => {
      await asUser(A);
      await rejectsSql(`delete from ${table}`, [], '42501');
    });
  }

  for (const table of financial) {
    it(`bloqueia escrita financeira direta em ${table}`, async () => {
      await asUser(A);
      await rejectsSql(`insert into ${table} default values`, [], '42501');
      await rejectsSql(`update ${table} set owner_id = $1`, [B], '42501');
    });
  }

  it('dono pode cadastrar, consultar, editar e inativar cliente e produto', async () => {
    await asUser(A);
    const customer = await db.query<{ owner_id: string }>(
      "insert into customers(name, phone) values ('Novo fictício', '+5511888888888') returning owner_id",
    );
    expect(customer.rows[0].owner_id).toBe(A);
    await db.query(
      "insert into products(name, price_cents) values ('Novo fictício', 1999)",
    );
    expect(
      (
        await db.query(
          'update customers set active = false where id = $1 returning id',
          [id(1)],
        )
      ).rows,
    ).toHaveLength(1);
    expect(
      (
        await db.query(
          'update products set price_cents = 20000, active = false where id = $1 returning id',
          [id(2)],
        )
      ).rows,
    ).toHaveLength(1);
    expect((await db.query('select customer_name from sales')).rows).toEqual([
      { customer_name: 'Cliente fictício' },
    ]);
    expect(
      (await db.query('select unit_price_cents::text from sale_items')).rows,
    ).toEqual([{ unit_price_cents: '10000' }]);
  });

  it('B não altera cadastros de A; RLS protege também com grants ampliados acidentalmente', async () => {
    await db.exec(
      'grant insert(owner_id), update(owner_id) on customers to authenticated',
    );
    await asUser(B);
    expect(
      (
        await db.query(
          "update customers set name = 'Invasão' where id = $1 returning id",
          [id(1)],
        )
      ).rows,
    ).toEqual([]);
    await rejectsSql(
      "insert into customers(owner_id, name, phone) values ($1, 'Invasão', '+5511999999999')",
      [A],
      '42501',
    );
    await rejectsSql(
      'update customers set owner_id = $1 where id = $2',
      [A, id(1, 'b')],
      '42501',
    );
  });

  it('RLS não permite escrita financeira mesmo se um grant for ampliado', async () => {
    await db.exec('grant insert, update on sales to authenticated');
    await asUser(A);
    await rejectsSql(
      "insert into sales(owner_id, customer_id, customer_name, customer_phone, kind, total_cents) values ($1,$2,'Fictício','+5511999999999','cash',100)",
      [A, id(1)],
      '42501',
    );
    expect(
      (await db.query('update sales set total_cents = 1 returning id')).rows,
    ).toEqual([]);
  });

  it('cadastros não aceitam identidade ausente nem troca de proprietário', async () => {
    await asUser('');
    await rejectsSql(
      "insert into products(name, price_cents) values ('Fictício', 100)",
      [],
      '42501',
    );
    await db.exec('reset role');
    await asUser(A);
    await rejectsSql(
      'update products set owner_id = $1 where id = $2',
      [B, id(2)],
      '42501',
    );
  });

  it.each(['0', '-1', '1.005', 'NaN', 'Infinity', '9007199254740992'])(
    'backend rejeita preço inválido %s sem arredondar',
    async (price) => {
      await asUser(A);
      await rejectsSql(
        "insert into products(name, price_cents) values ('Inválido', $1)",
        [price],
        '23514',
      );
    },
  );

  it('aceita o limite seguro em centavos', async () => {
    await asUser(A);
    expect(
      (
        await db.query(
          "insert into products(name, price_cents) values ('Limite', 9007199254740991) returning price_cents::text",
        )
      ).rows,
    ).toEqual([{ price_cents: '9007199254740991' }]);
  });

  it('rejeita nome vazio, telefone inválido e exclusão de usuário referenciado', async () => {
    await asUser(A);
    await rejectsSql(
      "insert into customers(name, phone) values (' ', '+5511999999999')",
      [],
      '23514',
    );
    await rejectsSql(
      "insert into customers(name, phone) values ('Fictício', 'abc')",
      [],
      '23514',
    );
    await db.exec('reset role');
    await rejectsSql('delete from auth.users where id = $1', [A], '23001');
  });

  it('FK composta rejeita vínculo de venda com cliente de outra conta', async () => {
    await rejectsSql(
      'update sales set customer_id = $1 where id = $2',
      [id(1, 'b'), id(3)],
      '23503',
    );
  });

  it('FKs compostas rejeitam vínculos cruzados nos itens e parcelas', async () => {
    await rejectsSql(
      'update sale_items set product_id = $1 where id = $2',
      [id(2, 'b'), id(4)],
      '23503',
    );
    await rejectsSql(
      'update installments set sale_id = $1 where id = $2',
      [id(3, 'b'), id(5)],
      '23503',
    );
    await rejectsSql(
      'update financial_events set sale_id = $1 where id = $2',
      [id(3, 'b'), id(7)],
      '23503',
    );
  });

  it('pagamento só referencia parcela da mesma venda e conta', async () => {
    await rejectsSql(
      'update payments set installment_id = $1 where id = $2',
      [id(5, 'b'), id(6)],
      '23503',
    );
    await db.query(
      `insert into sales(id, owner_id, customer_id, customer_name, customer_phone, kind, total_cents)
      values ($1,$2,$3,'Fictício','+5511999999999','installment',100)`,
      [id(9), A, id(1)],
    );
    await rejectsSql(
      'update payments set sale_id = $1 where id = $2',
      [id(9), id(6)],
      '23503',
    );
  });

  it('rejeita repetição de chave de pagamento e número de parcela', async () => {
    await rejectsSql(
      `insert into payments(owner_id, sale_id, installment_id, kind, amount_cents, paid_on, idempotency_key)
      values ($1,$2,$3,'installment',1,'2026-12-01',$4)`,
      [A, id(3), id(5), id(8)],
      '23505',
    );
    await rejectsSql(
      `insert into installments(owner_id, sale_id, number, original_amount_cents, amount_cents, original_due_on, due_on)
      values ($1,$2,1,1,1,'2027-01-31','2027-01-31')`,
      [A, id(3)],
      '23505',
    );
  });

  it('rejeita entrada igual ao total, quantidade fracionária e datas inválidas', async () => {
    await rejectsSql(
      'update sales set down_payment_cents = total_cents',
      [],
      '23514',
    );
    await rejectsSql('update sale_items set quantity = 1.5', [], '23514');
    await rejectsSql(
      "update installments set due_on = '2027-02-29'",
      [],
      '22008',
    );
    await rejectsSql(
      "update installments set due_on = 'infinity'",
      [],
      '23514',
    );
    await rejectsSql('update payments set amount_cents = 0', [], '23514');
    await rejectsSql('update payments set installment_id = null', [], '23514');
  });
});
