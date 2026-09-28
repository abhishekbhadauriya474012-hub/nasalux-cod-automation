import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Nasalux database...');

  // Clean existing seed data
  await prisma.orderEvent.deleteMany();
  await prisma.message.deleteMany();
  await prisma.order.deleteMany();

  // 1. Pending COD Order (#1001)
  const order1 = await prisma.order.create({
    data: {
      shopifyOrderId: 'gid://shopify/Order/demo_1001',
      shopifyOrderNumber: '1001',
      customerName: 'Kaphmingliana Hmingtea',
      customerPhone: '+916261234567',
      customerEmail: 'kaphmingliana.demo@example.com',
      totalAmount: 2598.0,
      currency: 'INR',
      paymentMethod: 'Cash on Delivery',
      isCOD: true,
      confirmationStatus: 'PENDING',
      whatsappMessageId: 'mock_1717000001_1001',
      events: {
        create: [
          {
            eventType: 'ORDER_RECEIVED',
            payload: JSON.stringify({ source: 'SEED', orderNumber: '1001', amount: 2598 }),
          },
          {
            eventType: 'COD_DETECTED',
            payload: JSON.stringify({ paymentMethod: 'Cash on Delivery', isCOD: true }),
          },
          {
            eventType: 'CONFIRMATION_CREATED',
            payload: JSON.stringify({ whatsappMessageId: 'mock_1717000001_1001' }),
          },
          {
            eventType: 'WHATSAPP_MESSAGE_GENERATED',
            payload: JSON.stringify({ type: 'ORDER_CONFIRMATION_TEMPLATE' }),
          },
        ],
      },
      messages: {
        create: [
          {
            channel: 'MOCK_WHATSAPP',
            direction: 'OUTBOUND',
            messageType: 'template_order_confirmation',
            externalMessageId: 'mock_1717000001_1001',
            content: `Hi Kaphmingliana 👋

Aapka Nasalux order receive ho gaya hai.

📦 Order: #1001
💰 Amount: ₹2,598
💳 Payment: Cash on Delivery

Please confirm your order below.

[ CONFIRM ORDER ]

[ CANCEL ORDER ]

Thank you!
Nasalux`,
          },
        ],
      },
    },
  });

  // 2. Confirmed COD Order (#1002)
  const order2 = await prisma.order.create({
    data: {
      shopifyOrderId: 'gid://shopify/Order/demo_1002',
      shopifyOrderNumber: '1002',
      customerName: 'Aarav Sharma',
      customerPhone: '+919876543210',
      customerEmail: 'aarav.sharma.demo@example.com',
      totalAmount: 1999.0,
      currency: 'INR',
      paymentMethod: 'Cash on Delivery',
      isCOD: true,
      confirmationStatus: 'CONFIRMED',
      whatsappMessageId: 'mock_1717000002_1002',
      events: {
        create: [
          {
            eventType: 'ORDER_RECEIVED',
            payload: JSON.stringify({ source: 'SEED', orderNumber: '1002', amount: 1999 }),
          },
          {
            eventType: 'COD_DETECTED',
            payload: JSON.stringify({ paymentMethod: 'Cash on Delivery' }),
          },
          {
            eventType: 'CONFIRMATION_CREATED',
            payload: JSON.stringify({ whatsappMessageId: 'mock_1717000002_1002' }),
          },
          {
            eventType: 'CONFIRM_CLICKED',
            payload: JSON.stringify({ customerPhone: '+919876543210', confirmedAt: new Date().toISOString() }),
          },
          {
            eventType: 'SHOPIFY_TAG_ADDED',
            payload: JSON.stringify({ tag: 'COD-CONFIRMED', isSimulated: true }),
          },
          {
            eventType: 'WHATSAPP_MESSAGE_GENERATED',
            payload: JSON.stringify({ type: 'CONFIRMATION_REPLY' }),
          },
        ],
      },
      messages: {
        create: [
          {
            channel: 'MOCK_WHATSAPP',
            direction: 'OUTBOUND',
            messageType: 'template_order_confirmation',
            externalMessageId: 'mock_1717000002_1002',
            content: `Hi Aarav 👋

Aapka Nasalux order receive ho gaya hai.

📦 Order: #1002
💰 Amount: ₹1,999
💳 Payment: Cash on Delivery

Please confirm your order below.

[ CONFIRM ORDER ]

[ CANCEL ORDER ]

Thank you!
Nasalux`,
          },
          {
            channel: 'MOCK_WHATSAPP',
            direction: 'INBOUND',
            messageType: 'button_reply',
            content: 'CONFIRM ORDER',
          },
          {
            channel: 'MOCK_WHATSAPP',
            direction: 'OUTBOUND',
            messageType: 'automated_reply_confirmed',
            externalMessageId: 'mock_1717000002_reply',
            content: `Thank you! Your Nasalux order has been confirmed successfully. ✅

We will process your order for dispatch.

Nasalux`,
          },
        ],
      },
    },
  });

  // 3. Cancelled COD Order (#1003)
  const order3 = await prisma.order.create({
    data: {
      shopifyOrderId: 'gid://shopify/Order/demo_1003',
      shopifyOrderNumber: '1003',
      customerName: 'Priya Patel',
      customerPhone: '+919123456789',
      customerEmail: 'priya.patel.demo@example.com',
      totalAmount: 3499.0,
      currency: 'INR',
      paymentMethod: 'Cash on Delivery',
      isCOD: true,
      confirmationStatus: 'CANCELLED',
      whatsappMessageId: 'mock_1717000003_1003',
      events: {
        create: [
          {
            eventType: 'ORDER_RECEIVED',
            payload: JSON.stringify({ source: 'SEED', orderNumber: '1003', amount: 3499 }),
          },
          {
            eventType: 'COD_DETECTED',
            payload: JSON.stringify({ paymentMethod: 'Cash on Delivery' }),
          },
          {
            eventType: 'CONFIRMATION_CREATED',
            payload: JSON.stringify({ whatsappMessageId: 'mock_1717000003_1003' }),
          },
          {
            eventType: 'CANCEL_CLICKED',
            payload: JSON.stringify({ customerPhone: '+919123456789', cancelledAt: new Date().toISOString() }),
          },
          {
            eventType: 'SHOPIFY_TAG_ADDED',
            payload: JSON.stringify({ tag: 'COD-CANCELLED', isSimulated: true }),
          },
          {
            eventType: 'WHATSAPP_MESSAGE_GENERATED',
            payload: JSON.stringify({ type: 'CANCELLATION_REPLY' }),
          },
        ],
      },
      messages: {
        create: [
          {
            channel: 'MOCK_WHATSAPP',
            direction: 'OUTBOUND',
            messageType: 'template_order_confirmation',
            externalMessageId: 'mock_1717000003_1003',
            content: `Hi Priya 👋

Aapka Nasalux order receive ho gaya hai.

📦 Order: #1003
💰 Amount: ₹3,499
💳 Payment: Cash on Delivery

Please confirm your order below.

[ CONFIRM ORDER ]

[ CANCEL ORDER ]

Thank you!
Nasalux`,
          },
          {
            channel: 'MOCK_WHATSAPP',
            direction: 'INBOUND',
            messageType: 'button_reply',
            content: 'CANCEL ORDER',
          },
          {
            channel: 'MOCK_WHATSAPP',
            direction: 'OUTBOUND',
            messageType: 'automated_reply_cancelled',
            externalMessageId: 'mock_1717000003_reply',
            content: `Your Nasalux order cancellation request has been received.

If this was a mistake, please contact us.

Nasalux`,
          },
        ],
      },
    },
  });

  console.log(`Seeded successfully:
  - #${order1.shopifyOrderNumber}: ${order1.customerName} (${order1.confirmationStatus})
  - #${order2.shopifyOrderNumber}: ${order2.customerName} (${order2.confirmationStatus})
  - #${order3.shopifyOrderNumber}: ${order3.customerName} (${order3.confirmationStatus})`);
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
