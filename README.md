# shessemu hub — універсальна адмін-панель

Одна адмінка для кількох проєктів (інтернет-магазини, Telegram Mini App тощо): метрики,
замовлення, оплати, клієнти й розсилки.

- **Без власної БД.** Адмінка нічого не зберігає: вона читає дані з API проєктів і показує їх.
- **Проєкти не підлаштовуються під адмінку.** Для кожного API на боці адмінки пишеться
  **адаптер** (`src/adapters/<adapter>/`), який перетворює це API на спільні типи.
- **Проєкти задаються лише в env** (назва, адаптер, URL, ключі), а не через інтерфейс.

Стек: TanStack Start (SSR) + React 19 + TypeScript, Tailwind 4, shadcn/ui, TanStack Query, zod,
Recharts. Працює як Node-сервер (`start.mjs`), а не як статика.

## Сторінки

| Шлях                   | Що там                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/login`               | Вхід адміністратора                                                                                              |
| `/`                    | Головна: картки проєктів з метриками за період і суми по всіх проєктах                                           |
| `/projects`            | Проєкти з env і статус зʼєднання з кожним (у меню немає, відкривається за адресою)                               |
| `/projects/:projectId` | Дашборд проєкту: графіки, статуси, продукти, останні 10 замовлень                                                |
| `/orders`              | Замовлення всіх проєктів в одній таблиці, фільтри в URL; `?order=<projectId>:<orderId>` відкриває панель деталей |
| `/users`               | Клієнти проєктів (лише перегляд)                                                                                 |
| `/payments`            | Оплати, зібрані із замовлень                                                                                     |
| `/broadcasts`          | Розсилка повідомлень клієнтам (через адаптер)                                                                    |
| `/settings`            | Налаштування: тема інтерфейсу, менеджери (поки мок, у памʼяті), обліковий запис                                  |
| `/health`              | Healthcheck, доступний без входу                                                                                 |

Без сесії недоступні жодна сторінка і жодна server function, крім `/login` і `/health`.

## Запуск

### Локально

```bash
cp .env.example .env
npm install
npm run set-admin   # задати свій логін і пароль адміністратора
npm run dev
```

З `.env.example` адмінка запускається одразу: два мок-проєкти з різними валютами, вхід
`admin` / `admin`. **Обовʼязково змініть логін, пароль і `SESSION_SECRET` перед реальним
використанням.**

### Docker Compose

```bash
cp .env.example .env    # і заповнити
docker compose up -d --build
```

Збірка — всередині Docker (multi-stage `Dockerfile`), локально `npm run build` не потрібен.
Змінні беруться з `.env` поруч із `docker-compose.yml` під час **запуску** контейнера, в образ
вони не потрапляють. Порт — `PORT` (за замовчуванням 3000). Після зміни `.env`:
`docker compose up -d` (перезапуск контейнера).

### Перевірки

```bash
npm run lint
npx tsc --noEmit
```

## Змінні середовища

### Адмінка

| Змінна                | Опис                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------- |
| `PORT`                | Порт сервера                                                                           |
| `ADMIN_LOGIN`         | Логін адміністратора                                                                   |
| `ADMIN_PASSWORD_HASH` | Хеш пароля (scrypt): `npm run set-admin` або `node scripts/hash-password.mjs <пароль>` |
| `SESSION_SECRET`      | Секрет для підпису cookie сесії, ≥ 32 символи (`openssl rand -hex 32`)                 |
| `BACKEND_API_URL`     | Куди проксіюється `/api/*` (лише з сесією)                                             |

### Проєкти

```env
# Список підключених проєктів (id через кому)
PROJECTS=shop,music

PROJECT_SHOP_NAME=Shop               # назва в інтерфейсі (обовʼязково)
PROJECT_SHOP_ADAPTER=shop            # ключ адаптера з src/adapters/index.ts (обовʼязково)
PROJECT_SHOP_DESCRIPTION=video       # короткий опис під назвою (опційно)
PROJECT_SHOP_URL=https://api.shop.example.com
PROJECT_SHOP_TOKEN=xxxxxxxx          # авторизація — те, що вимагає адаптер

PROJECT_MUSIC_NAME=Music
PROJECT_MUSIC_ADAPTER=music
PROJECT_MUSIC_URL=https://api.music.example.com
PROJECT_MUSIC_LOGIN=admin            # якщо API видає токен лише через логін
PROJECT_MUSIC_PASSWORD=xxxxxxxx
```

- Префікс змінних — `PROJECT_<ID>_`, де `<ID>` — id з `PROJECTS` великими літерами
  (`my-shop` → `PROJECT_MY_SHOP_`).
- Які ще змінні потрібні, визначає `envSchema` адаптера. Вони перевіряються через zod під час
  старту: якщо чогось бракує, це видно в логах (`[config] …`) і на сторінці `/projects`, а
  решта проєктів працює.
- Значення змінних з `TOKEN`, `KEY`, `SECRET`, `PASSWORD`, `LOGIN`, `AUTH` у назві вважаються
  секретами: вони маскуються в текстах помилок і ніколи не віддаються в браузер.

### ⚠️ Секрети — лише на сервері

Не використовуйте `VITE_*` для ключів: усе з `VITE_*` вшивається в JS-бандл. Секрети читаються
лише на Node-сервері адмінки (`process.env`). Браузер викликає server functions
(`createServerFn`), а вони через адаптер ходять у проєкт із ключем. У браузер повертаються лише
безпечні дані.

Перевірка після збірки: значення секретів з `.env` не мають знаходитись у `dist/client`:

```bash
npm run build
grep -rF "<значення токена>" dist/client && echo "ВИТІК!" || echo "ок"
```

## Як підключити проєкт

1. Якщо для API цього проєкту ще немає адаптера — напишіть його (див. нижче).
2. Додайте id у `PROJECTS` і змінні `PROJECT_<ID>_*` у `.env`.
3. Перезапустіть сервер / контейнер.
4. Відкрийте `/projects`: проєкт має бути «Онлайн». Якщо ні — там буде текст помилки
   (невірний токен, відсутня змінна, таймаут тощо).

## Як написати адаптер (на прикладі мок-адаптера)

Готовий приклад — `src/adapters/mock/` (дані генеруються в памʼяті, без мережі). Інтерфейс —
`ProjectAdapter` у `src/core/adapter.ts`, спільні типи — у `src/core/types.ts`.

**1. Створіть папку** `src/adapters/<adapter>/index.ts`.

**2. Опишіть змінні env** — ключі без префікса `PROJECT_<ID>_`:

```ts
const envSchema = z.object({
  URL: z.string().url(),
  TOKEN: z.string().min(1),
  CURRENCY: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("UAH"),
});
type Env = z.infer<typeof envSchema>;
```

**3. Опишіть продукти й статуси.** Кожен статус API привʼязується до спільної групи
(`new`, `pending_payment`, `paid`, `in_progress`, `completed`, `cancelled`, `failed`). На групах
працюють фільтр «усі замовлення», кольори бейджів, оплати й метрики. Продукти з id `song` і
`video` потрапляють у підпункти меню «Замовлення → Пісня / Відео».

```ts
products: [{ id: "video", label: "Відео" }],
statuses: [
  { id: "created", label: "Створено", group: "new" },
  { id: "paid", label: "Оплачено", group: "paid" },
  // …
],
```

**4. Реалізуйте методи** через `defineAdapter<Env>({ … })`:

| Метод                               | Що робить                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `ping(ctx)`                         | Перевіряє зʼєднання й авторизацію (для `/projects`)                                                  |
| `getMetrics(ctx, range)`            | Метрики за період; чого API не дає — `null`, UI покаже «—»                                           |
| `listOrders(ctx, q)`                | Порція замовлень **від нових до старих** + `nextCursor` (рядок у вашому форматі: сторінка, дата, id) |
| `getOrder(ctx, id)`                 | Повне замовлення: `raw` (оригінальна відповідь), `files`, `history`                                  |
| `unsupportedFilters?`               | Фільтри, яких API не вміє — UI покаже, що для проєкту фільтр не застосовано                          |
| `listCustomers?(ctx)`               | Клієнти напряму; без методу вони збираються із замовлень                                             |
| `actions?(order)` / `runAction?(…)` | Дії над замовленням (кнопки в панелі деталей)                                                        |
| `sendBroadcast?(ctx, message, ids)` | Розсилка клієнтам; без методу розсилка для проєкту недоступна                                        |

Правила:

- Запити — лише через `ctx.fetch` (таймаут 10 с уже вбудований). Змінні — у `ctx.env`.
- Авторизацію (заголовок, формат токена, логін і оновлення токена при `401`) адаптер робить сам.
- **Відповіді API валідуйте через zod.** Якщо API змінилося, користувач побачить зрозумілу
  помилку, а не зламану сторінку. Для повідомлень людині кидайте `AdapterError` з
  `src/core/errors.ts`: `throw new AdapterError("Невірний токен доступу", { status: 401 })`.
- Суми — у мінімальних одиницях валюти (копійках), дати — ISO 8601.

**5. Зареєструйте адаптер** одним рядком у `src/adapters/index.ts`:

```ts
export const adapters = { mock: mockAdapter, shop: shopAdapter /* ← новий */ };
```

**6. Підключіть проєкт** у `.env` (`PROJECT_<ID>_ADAPTER=shop` + його змінні) і перезапустіть.
Ядро адмінки при цьому не змінюється.

## Як написати компонент деталей замовлення

Панель деталей (`/orders?order=<projectId>:<orderId>`) має спільні блоки (шапка, файли, історія,
дії) і тіло — своє для кожного адаптера й продукту. Тіло обирається в реєстрі
`src/order-details/registry.ts` у такому порядку:

`${adapter}:${product}` → `${adapter}:*` → `RawDetails`

`RawDetails` — фолбек: показує `order.raw` деревом «поле — значення», тож будь-яке замовлення
можна переглянути ще до того, як для нього написано компонент.

**1. Створіть файл** `src/order-details/<adapter>/<product>.tsx`. Приклад —
`src/order-details/mock/video.tsx`:

```tsx
const schema = z.object({
  video: z.object({ occasion: z.string(), duration_sec: z.number().optional() }),
});

export function VideoDetails({ order }: { order: OrderDetailView }) {
  const parsed = schema.safeParse(order.raw);
  if (!parsed.success) return <RawDetails order={order} />; // формат несподіваний — показуємо все
  return (
    <Fields
      items={[
        ["Привід", parsed.data.video.occasion],
        ["Тривалість", `${parsed.data.video.duration_sec} с`],
      ]}
    />
  );
}
```

**2. Зареєструйте його одним рядком** у `src/order-details/registry.ts`:

```ts
const renderers = {
  "mock-video:video": VideoDetails, // конкретний продукт адаптера
  "music:*": MusicDetails, // усі продукти адаптера
};
```

Для компонентів із власним тілом панель додатково показує розгортний блок «Усі поля з API
проєкту» з `RawDetails`.
nУ мок-проєкті «Проект 1» (`mock-video`) є продукт «Листівка» без власного компонента — його
замовлення показуються через `RawDetails`.

## Структура

```
src/
  adapters/          адаптери проєктів + реєстр (index.ts)
  core/              ядро: інтерфейс адаптера, типи, env, обʼєднання замовлень (*.server.ts — лише сервер)
  server-fns/        server functions, які викликає браузер (усі за requireAuth)
  order-details/     компоненти тіла панелі деталей + реєстр
  routes/            сторінки
  components/        UI (shadcn/ui у components/ui)
  lib/               форматування, періоди, запити TanStack Query
```
