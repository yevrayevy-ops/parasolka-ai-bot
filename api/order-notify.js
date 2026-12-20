const crypto = require("crypto");

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GOOGLE_SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

const IN_STOCK_CATEGORY = "Товари в наявності";

const TRANSLATIONS_URL =
  "https://telegramshopminiapp.vercel.app/translations.json";
const TRANSLATIONS_TTL_MS = 60 * 60 * 1000;

let translationsCache = null;
let translationsCacheAt = 0;

// Переводы названий товаров (en/hu) из мини-приложения.
// Любая ошибка — откат на украинское название.
async function getTranslations() {
  if (
    translationsCache &&
    Date.now() - translationsCacheAt < TRANSLATIONS_TTL_MS
  ) {
    return translationsCache;
  }

  try {
    const response = await fetch(TRANSLATIONS_URL);

    if (!response.ok) {
      return translationsCache;
    }

    const data = await response.json();

    if (data && typeof data === "object") {
      translationsCache = data;
      translationsCacheAt = Date.now();
    }
  } catch (error) {
    console.error("Translations fetch error:", error);
  }

  return translationsCache;
}

function localizedName(item, language, translations) {
  const fallback = item.name || String(item.id);

  if (
    (language !== "en" && language !== "hu") ||
    !translations
  ) {
    return fallback;
  }

  const byId = translations[String(item.id)];

  if (byId && byId[language]) {
    return byId[language];
  }

  // Обратный индекс по украинскому названию.
  for (const entry of Object.values(translations)) {
    if (entry && entry.uk === item.name && entry[language]) {
      return entry[language];
    }
  }

  return fallback;
}

// Тексты из шаблонов от 19.12.2026 (фаза 1: подтверждение заказа).
const TEXTS = {
  uk: {
    greeting: order =>
      `Добрий день! Дякуємо за замовлення №${order} у Parasolka Food Shop 💛`,
    discount: "Знижка:",
    total: "До сплати:",
    allInStock: point =>
      `✅ Усе в наявності. Забрати можна за адресою ${point} за домовленістю.`,
    preorder: point =>
      `🕐 Частина товарів — попереднє замовлення, ми повідомимо, коли вони будуть готові. Забрати можна за адресою ${point} за домовленістю.`,
    problem: (items, point) =>
      `⚠️ На жаль, зараз немає: ${items}. Ми зв’яжемося з вами щодо заміни або видалення з замовлення. Забрати решту можна за адресою ${point} за домовленістю.`,
    delivery:
      "🚚 Доставку оформлено, ми зв’яжемося з вами для підтвердження деталей.",
    donation:
      "20% вартості замовлення йде на дитячі програми Parasolka.",
    contactSoonPickup:
      "📩 Замовлення отримано. Найближчим часом з вами зв’яжеться людина, щоб домовитися, коли забрати.",
    contactSoonDelivery:
      "📩 Замовлення отримано. Найближчим часом з вами зв’яжеться людина, щоб домовитися про доставку.",
    questions:
      "З усіх питань можете писати в Telegram @Jeniay1."
  },
  ru: {
    greeting: order =>
      `Добрый день! Спасибо за заказ №${order} в Parasolka Food Shop 💛`,
    discount: "Скидка:",
    total: "К оплате:",
    allInStock: point =>
      `✅ Всё в наличии. Забрать можно по адресу ${point} по договорённости.`,
    preorder: point =>
      `🕐 Часть товаров — предварительный заказ, мы сообщим, когда они будут готовы. Забрать можно по адресу ${point} по договорённости.`,
    problem: (items, point) =>
      `⚠️ К сожалению, сейчас нет: ${items}. Мы свяжемся с вами по поводу замены или удаления из заказа. Остальное забрать можно по адресу ${point} по договорённости.`,
    delivery:
      "🚚 Доставка оформлена, мы свяжемся с вами для подтверждения деталей.",
    donation:
      "20% стоимости заказа идёт на детские программы Parasolka.",
    contactSoonPickup:
      "📩 Заказ получен. В ближайшее время с вами свяжется человек и договорится, когда забрать.",
    contactSoonDelivery:
      "📩 Заказ получен. В ближайшее время с вами свяжется человек и договорится о доставке.",
    questions:
      "По всем вопросам можете писать в Telegram @Jeniay1."
  },
  en: {
    greeting: order =>
      `Hello! Thank you for order #${order} at Parasolka Food Shop 💛`,
    discount: "Discount:",
    total: "Total:",
    allInStock: point =>
      `✅ Everything is in stock. Pickup at ${point} by arrangement.`,
    preorder: point =>
      `🕐 Some items are pre-order; we will let you know when they are ready. Pickup at ${point} by arrangement.`,
    problem: (items, point) =>
      `⚠️ Sorry, currently out of stock: ${items}. We will contact you about a replacement or removing it from the order. The rest can be picked up at ${point} by arrangement.`,
    delivery:
      "🚚 Delivery is arranged; we will contact you to confirm the details.",
    donation:
      "20% of your order supports Parasolka children's programs.",
    contactSoonPickup:
      "📩 Your order has been received. Someone will contact you shortly to arrange pickup.",
    contactSoonDelivery:
      "📩 Your order has been received. Someone will contact you shortly to arrange delivery.",
    questions:
      "For any questions, you can message us on Telegram @Jeniay1."
  },
  hu: {
    greeting: order =>
      `Jó napot! Köszönjük a(z) ${order}. számú rendelését a Parasolka Food Shopban 💛`,
    discount: "Kedvezmény:",
    total: "Fizetendő:",
    allInStock: point =>
      `✅ Minden készleten van. Átvétel egyeztetés alapján: ${point}.`,
    preorder: point =>
      `🕐 Egyes termékek előrendelésben vannak; jelezzük, amikor elkészülnek. Átvétel egyeztetés alapján: ${point}.`,
    problem: (items, point) =>
      `⚠️ Sajnos jelenleg nincs készleten: ${items}. Felvesszük Önnel a kapcsolatot a helyettesítés vagy a rendelésből való törlés ügyében. A többi átvehető egyeztetés alapján: ${point}.`,
    delivery:
      "🚚 A kiszállítást rögzítettük, felvesszük Önnel a kapcsolatot a részletek egyeztetésére.",
    donation:
      "A rendelés értékének 20%-a a Parasolka gyermekprogramjait támogatja.",
    contactSoonPickup:
      "📩 Rendelését megkaptuk. Hamarosan felvesszük Önnel a kapcsolatot, hogy egyeztessük az átvétel időpontját.",
    contactSoonDelivery:
      "📩 Rendelését megkaptuk. Hamarosan felvesszük Önnel a kapcsolatot, hogy egyeztessük a kiszállítást.",
    questions:
      "Kérdés esetén írjon nekünk Telegramon: @Jeniay1."
  }
};

function pickLanguage(languageCode) {
  const code = String(languageCode || "")
    .toLowerCase()
    .split("-")[0];

  if (TEXTS[code]) {
    return code;
  }

  // По умолчанию украинский (как в шаблонах).
  return "uk";
}

function formatMoney(value) {
  return (
    Number(value || 0).toLocaleString("uk-UA") + " Ft"
  );
}

// Проверка подписи Telegram Mini App initData:
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
function verifyInitData(initData) {
  if (!initData || !TELEGRAM_BOT_TOKEN) {
    return null;
  }

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");

  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    return null;
  }

  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(TELEGRAM_BOT_TOKEN)
    .digest();

  const expectedHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const hashBuffer = Buffer.from(hash, "hex");
  const expectedBuffer = Buffer.from(expectedHash, "hex");

  if (
    hashBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(hashBuffer, expectedBuffer)
  ) {
    return null;
  }

  // initData не старше суток.
  const authDate = Number(params.get("auth_date") || 0);

  if (
    authDate &&
    Date.now() / 1000 - authDate > 24 * 60 * 60
  ) {
    return null;
  }

  try {
    return JSON.parse(params.get("user") || "null");
  } catch (error) {
    return null;
  }
}

async function getCatalog() {
  if (!GOOGLE_SCRIPT_URL) {
    return null;
  }

  const response = await fetch(GOOGLE_SCRIPT_URL);

  if (!response.ok) {
    return null;
  }

  const data = await response.json();

  return Array.isArray(data) ? data : null;
}

// Проверка наличия с учётом порядка оформления: мини-приложение сначала
// записывает заказ в Apps Script (сток уже списан, товар с остатком 0
// выпадает из каталога), и только потом вызывает order-notify. Поэтому
// остаток в каталоге — это сток ПОСЛЕ заказа, и сравнивать заказанное
// количество с ним нельзя: заказ ровно в остаток выглядел как отсутствие.
//
// Сток до заказа берём из снимка, который приложение присылает в item
// (stockQuantity/available на момент оформления). Предупреждение — только
// если заказанного количества реально не хватает или товар недоступен.
// Категория не «Товари в наявності» — предзаказ, не проблема.
//
// Для старых версий приложения без снимка: сток до заказа восстанавливаем
// как остаток + заказанное; товар из стоковой категории, выпавший из
// каталога, считаем выкупленным этим заказом, а не отсутствующим.
function checkAvailability(items, catalog) {
  const problems = [];
  let hasPreorder = false;

  if (!catalog) {
    return { problems, hasPreorder, checked: false };
  }

  for (const item of items) {
    const quantity = Number(item.quantity || 0);
    const product = catalog.find(
      p => String(p.id) === String(item.id)
    );
    const category =
      item.category || (product && product.category) || "";
    const isInStockCategory = category === IN_STOCK_CATEGORY;
    const hasSnapshot =
      item.stockQuantity !== undefined &&
      item.stockQuantity !== null;

    if (hasSnapshot) {
      if (item.available === false) {
        problems.push({ id: item.id, name: item.name || String(item.id) });
        continue;
      }

      if (!isInStockCategory) {
        hasPreorder = true;
        continue;
      }

      const stockBefore = Number(item.stockQuantity || 0);

      if (quantity > stockBefore) {
        problems.push({
          id: item.id,
          name: item.name || String(item.id),
          suffix: ` (${stockBefore})`
        });
      }

      continue;
    }

    // Без снимка стока (старое приложение).
    if (!product || !product.available) {
      if (isInStockCategory) {
        // Выпал из каталога после списания — заказ ровно в остаток.
        continue;
      }

      problems.push({ id: item.id, name: item.name || String(item.id) });
      continue;
    }

    if (product.category === IN_STOCK_CATEGORY) {
      // Остаток после списания + заказанное = сток до заказа.
      const stockBefore =
        Number(product.stockQuantity || 0) + quantity;

      if (quantity > stockBefore) {
        problems.push({
          id: item.id,
          name: product.name,
          suffix: ` (${stockBefore})`
        });
      }
    } else {
      hasPreorder = true;
    }
  }

  return { problems, hasPreorder, checked: true };
}

function formatProblems(problems, language, translations) {
  return problems
    .map(
      problem =>
        localizedName(problem, language, translations) +
        (problem.suffix || "")
    )
    .join(", ");
}

async function sendTelegramMessage(chatId, text, extra = {}) {
  const response = await fetch(
    `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...extra
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      "Telegram sendMessage error: " +
        (await response.text())
    );
  }
}


// Уведомление владельцу о новом заказе (по-русски).
// Ошибка уведомления не должна ломать ответ покупателю.
async function notifyAdmin(text) {
  if (!ADMIN_CHAT_ID) {
    return;
  }

  try {
    await sendTelegramMessage(ADMIN_CHAT_ID, text);
  } catch (error) {
    console.error("Admin notify error:", error);
  }
}

const DEFAULT_PICKUP_POINT = "Szondi utca 33";

// Точка выдачи из заказа приложения; старые версии без поля —
// главная точка по умолчанию.
function pickupPointName(order) {
  const name = String(order?.pickupPoint?.name || "")
    .trim()
    .slice(0, 120);
  return name || DEFAULT_PICKUP_POINT;
}

function buildAdminOrderText(user, order, orderNumber, items, availability, isDelivery, source) {
  const isWeb = source === "web";
  const buyerName = isWeb
    ? String(order.name || "").trim()
    : [user.first_name, user.last_name]
        .filter(Boolean)
        .join(" ");
  const username = !isWeb && user.username ? ` (@${user.username})` : "";

  const itemsText = items
    .map(
      item =>
        `• ${item.name} × ${item.quantity} — ` +
        formatMoney(
          Number(item.price || 0) * Number(item.quantity || 0)
        )
    )
    .join("\n");

  let text =
    `🛒 Новый заказ №${orderNumber}${isWeb ? " (🌐 с сайта)" : ""}\n` +
    `Покупатель: ${buyerName || "без имени"}${username}\n` +
    (order.phone ? `Телефон: ${order.phone}\n` : "") +
    `${itemsText}\n`;

  const discount = Number(order.onlineDiscount || 0);

  if (discount > 0) {
    text += `Скидка: −${formatMoney(discount)}\n`;
  }

  text += `Итого: ${formatMoney(order.total)}\n`;
  text += isDelivery
    ? "Получение: доставка\n"
    : `Получение: самовывоз, точка выдачи ${pickupPointName(order)}\n`;

  if (availability.problems.length) {
    text += `⚠️ Нет в наличии: ${formatProblems(availability.problems, "uk", null)}`;
  } else if (availability.hasPreorder) {
    text += "🕐 Часть товаров — предзаказ";
  } else if (availability.checked) {
    text += "✅ Всё в наличии";
  }

  return text;
}

function setCorsHeaders(res) {
  res.setHeader(
    "Access-Control-Allow-Origin",
    "https://telegramshopminiapp.vercel.app"
  );
  res.setHeader(
    "Access-Control-Allow-Methods",
    "POST, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type"
  );
}

module.exports = async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed"
    });
  }

  try {
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};

    const order = body.order || {};
    const items = Array.isArray(order.items)
      ? order.items
      : [];

    if (!items.length) {
      return res.status(400).json({
        success: false,
        error: "Order has no items"
      });
    }

    // Веб-заказ без Telegram: покупателю сообщение не отправляем,
    // уведомляем только владельца. Требуем имя и телефон.
    const isWeb = !body.initData && body.source === "web";
    let user = null;

    if (isWeb) {
      const name = String(order.name || "").trim();
      const phone = String(order.phone || "").trim();

      if (!name || !phone || items.length > 100) {
        return res.status(400).json({
          success: false,
          error: "Web order needs name and phone"
        });
      }
    } else {
      user = verifyInitData(body.initData);

      if (!user || !user.id) {
        return res.status(401).json({
          success: false,
          error: "Invalid initData"
        });
      }
    }

    const language = pickLanguage(
      isWeb ? body.language : user.language_code
    );
    const texts = TEXTS[language];
    const orderNumber = body.orderNumber ?? order.orderNumber ?? "";

    let catalog = null;

    try {
      catalog = await getCatalog();
    } catch (error) {
      console.error("Catalog fetch error:", error);
    }

    const availability = checkAvailability(items, catalog);

    const translations =
      language === "en" || language === "hu"
        ? await getTranslations()
        : null;

    const itemsText = items
      .map(
        item =>
          `• ${localizedName(item, language, translations)} × ${item.quantity} — ` +
          formatMoney(
            Number(item.price || 0) *
              Number(item.quantity || 0)
          )
      )
      .join("\n");

    let message =
      `${texts.greeting(orderNumber)}\n` +
      `${itemsText}\n`;

    const discount = Number(order.onlineDiscount || 0);

    if (discount > 0) {
      message +=
        `${texts.discount} −${formatMoney(discount)}\n`;
    }

    message +=
      `${texts.total} ${formatMoney(order.total)}\n`;

    const isDelivery = order.fulfillment === "delivery";
    const pointName = pickupPointName(order);

    if (isDelivery) {
      message += `${texts.delivery}\n`;
    } else if (availability.problems.length) {
      message +=
        `${texts.problem(formatProblems(availability.problems, language, translations), pointName)}\n`;
    } else if (availability.hasPreorder) {
      message += `${texts.preorder(pointName)}\n`;
    } else {
      message += `${texts.allInStock(pointName)}\n`;
    }

    message +=
      `${isDelivery ? texts.contactSoonDelivery : texts.contactSoonPickup}\n`;
    message += `${texts.questions}\n`;
    message += texts.donation;

    if (!isWeb) {
      await sendTelegramMessage(user.id, message);
    }

    await notifyAdmin(
      buildAdminOrderText(
        user || {},
        order,
        orderNumber,
        items,
        availability,
        isDelivery,
        isWeb ? "web" : "telegram"
      )
    );

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("ORDER NOTIFY ERROR:", error);

    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
};
