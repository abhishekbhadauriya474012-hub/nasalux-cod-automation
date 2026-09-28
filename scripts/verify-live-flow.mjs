const API_BASE = 'http://localhost:3000';
const WEB_BASE = 'http://localhost:5173';

async function runVerification() {
  console.log('====================================================');
  console.log('  NASALUX COD AUTOMATION - LIVE VERIFICATION SUITE');
  console.log('====================================================\n');

  const results = [];

  const record = (step, name, passed, details = '') => {
    results.push({ step, name, passed, details });
    const status = passed ? '✅ PASS' : '❌ FAIL';
    console.log(`[${status}] Step ${step}: ${name}`);
    if (details) console.log(`       Details: ${details}`);
  };

  try {
    // 1. Check Frontend is accessible
    const webRes = await fetch(`${WEB_BASE}/`);
    record(1, 'Frontend Web App is accessible (http://localhost:5173)', webRes.status === 200, `HTTP Status: ${webRes.status}`);

    // 2. Check Backend Health
    const healthRes = await fetch(`${API_BASE}/health`);
    const healthData = await healthRes.json();
    record(2, 'Backend Health Endpoint', healthData.status === 'ok' && healthData.demoMode === true, `Service: ${healthData.service}, DemoMode: ${healthData.demoMode}`);

    // 3. Check Dashboard Stats & Settings
    const statsRes = await fetch(`${API_BASE}/api/orders/stats`);
    const statsData = await statsRes.json();
    record(3, 'Admin Dashboard Stats API', statsRes.status === 200, `Total: ${statsData.total}, Pending: ${statsData.pending}, Confirmed: ${statsData.confirmed}, Cancelled: ${statsData.cancelled}`);

    // 4. Create new Test COD Order
    const orderNumber1 = `TEST_${Date.now() % 10000}`;
    const createRes1 = await fetch(`${API_BASE}/api/test-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Kaphmingliana Hmingtea',
        customerPhone: '+916261234567',
        customerEmail: 'kaphmingliana@live-demo.test',
        shopifyOrderNumber: orderNumber1,
        totalAmount: 2598,
        paymentMethod: 'Cash on Delivery',
        isCOD: true,
      }),
    });
    const createData1 = await createRes1.json();
    const order1 = createData1.order;
    record(4, 'Create New COD Test Order (# ' + orderNumber1 + ')', createRes1.status === 201 && order1.isCOD === true, `ID: ${order1?.id}, Name: ${order1?.customerName}, Phone: ${order1?.customerPhone}`);

    // 5. Verify Order appears as PENDING
    const getOrderRes1 = await fetch(`${API_BASE}/api/orders/${order1.id}`);
    const orderDetails1 = await getOrderRes1.json();
    record(5, 'Verify Order Status is PENDING', orderDetails1.confirmationStatus === 'PENDING', `Status: ${orderDetails1.confirmationStatus}`);

    // 6. Verify Generated Customer Message in Mock WhatsApp
    const messagesRes1 = await fetch(`${API_BASE}/api/orders/${order1.id}/messages`);
    const messages1 = await messagesRes1.json();
    const initialTemplate = messages1.find(m => m.messageType === 'template_order_confirmation' || m.messageType === 'template');
    const hasCorrectContent = initialTemplate && initialTemplate.content.includes('Kaphmingliana') && initialTemplate.content.includes(orderNumber1) && initialTemplate.content.includes('[ CONFIRM ORDER ]');
    record(6, 'Verify Outbound WhatsApp Confirmation Message Template', Boolean(hasCorrectContent), `External ID: ${initialTemplate?.externalMessageId}`);

    // 7. Click CONFIRM ORDER
    const confirmRes1 = await fetch(`${API_BASE}/api/orders/${order1.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const confirmData1 = await confirmRes1.json();
    record(7, 'Click CONFIRM ORDER in Simulator', confirmRes1.status === 200 && confirmData1.success === true, `Response: "${confirmData1.message}"`);

    // 8. Verify Status Changed to CONFIRMED
    const orderAfterConfirm = await (await fetch(`${API_BASE}/api/orders/${order1.id}`)).json();
    record(8, 'Verify Order Status transitioned to CONFIRMED', orderAfterConfirm.confirmationStatus === 'CONFIRMED', `Status: ${orderAfterConfirm.confirmationStatus}`);

    // 9. Verify Confirmation Events & Simulated Shopify Tag
    const eventsRes1 = await fetch(`${API_BASE}/api/events?orderId=${order1.id}`);
    const eventsData1 = await eventsRes1.json();
    const eventTypes1 = eventsData1.items.map(e => e.eventType);
    const hasConfirmEvent = eventTypes1.includes('CONFIRM_CLICKED');
    const hasTagEvent = eventTypes1.includes('SHOPIFY_TAG_ADDED');
    record(9, 'Verify Audit Events & Simulated COD-CONFIRMED Tag', hasConfirmEvent && hasTagEvent, `Events found: ${eventTypes1.join(', ')}`);

    // 10. Verify Automated WhatsApp Reply Message
    const updatedMessages1 = await (await fetch(`${API_BASE}/api/orders/${order1.id}/messages`)).json();
    const replyMsg1 = updatedMessages1.find(m => m.direction === 'OUTBOUND' && m.messageType.includes('reply'));
    record(10, 'Verify Automated WhatsApp Confirmation Reply', Boolean(replyMsg1 && replyMsg1.content.includes('confirmed successfully. ✅')), `Reply content: "${replyMsg1?.content?.split('\n')[0]}"`);

    // 11. Create Second Test Order for Cancellation
    const orderNumber2 = `TEST_${(Date.now() + 1) % 10000}`;
    const createRes2 = await fetch(`${API_BASE}/api/test-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Priya Patel',
        customerPhone: '+919123456789',
        customerEmail: 'priya@live-demo.test',
        shopifyOrderNumber: orderNumber2,
        totalAmount: 3499,
        paymentMethod: 'Cash on Delivery',
        isCOD: true,
      }),
    });
    const createData2 = await createRes2.json();
    const order2 = createData2.order;
    record(11, 'Create Second Test COD Order (# ' + orderNumber2 + ')', createRes2.status === 201, `ID: ${order2?.id}`);

    // 12. Click CANCEL ORDER in Mock WhatsApp
    const cancelRes2 = await fetch(`${API_BASE}/api/orders/${order2.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const cancelData2 = await cancelRes2.json();
    record(12, 'Click CANCEL ORDER in Simulator', cancelRes2.status === 200 && cancelData2.success === true, `Response: "${cancelData2.message}"`);

    // 13. Verify Status Changed to CANCELLED & Tagged COD-CANCELLED
    const orderAfterCancel = await (await fetch(`${API_BASE}/api/orders/${order2.id}`)).json();
    const eventsRes2 = await fetch(`${API_BASE}/api/events?orderId=${order2.id}`);
    const eventsData2 = await eventsRes2.json();
    const eventTypes2 = eventsData2.items.map(e => e.eventType);
    record(13, 'Verify Status is CANCELLED and COD-CANCELLED Tag Event Recorded', orderAfterCancel.confirmationStatus === 'CANCELLED' && eventTypes2.includes('CANCEL_CLICKED') && eventTypes2.includes('SHOPIFY_TAG_ADDED'), `Status: ${orderAfterCancel.confirmationStatus}, Events: ${eventTypes2.join(', ')}`);

    // 14. Test Duplicate Confirmation (Idempotency)
    const dupConfirmRes = await fetch(`${API_BASE}/api/orders/${order1.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const dupConfirmData = await dupConfirmRes.json();
    record(14, 'Duplicate Confirmation Idempotency Test', dupConfirmRes.status === 200 && dupConfirmData.message.includes('already been confirmed'), `Message: "${dupConfirmData.message}"`);

    // 15. Test Duplicate Cancellation (Idempotency)
    const dupCancelRes = await fetch(`${API_BASE}/api/orders/${order2.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const dupCancelData = await dupCancelRes.json();
    record(15, 'Duplicate Cancellation Idempotency Test', dupCancelRes.status === 200 && dupCancelData.message.includes('already been cancelled'), `Message: "${dupCancelData.message}"`);

    // 16. Test Invalid State Transition (CONFIRMED -> CANCELLED)
    const invalidCancelRes = await fetch(`${API_BASE}/api/orders/${order1.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const invalidCancelData = await invalidCancelRes.json();
    record(16, 'Block Invalid State Transition (CONFIRMED -> CANCELLED)', invalidCancelRes.status === 400 && invalidCancelData.error.includes('Invalid state transition'), `Rejected with: "${invalidCancelData.error}"`);

    // 17. Test Invalid State Transition (CANCELLED -> CONFIRMED)
    const invalidConfirmRes = await fetch(`${API_BASE}/api/orders/${order2.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const invalidConfirmData = await invalidConfirmRes.json();
    record(17, 'Block Invalid State Transition (CANCELLED -> CONFIRMED)', invalidConfirmRes.status === 400 && invalidConfirmData.error.includes('Invalid state transition'), `Rejected with: "${invalidConfirmData.error}"`);

    // 18. Test Resend Cooldown Enforcement
    // Create a pending order
    const orderNumber3 = `TEST_${(Date.now() + 2) % 10000}`;
    const createRes3 = await fetch(`${API_BASE}/api/test-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Cooldown Tester',
        customerPhone: '+919988776655',
        shopifyOrderNumber: orderNumber3,
        totalAmount: 1500,
        isCOD: true,
      }),
    });
    const order3 = (await createRes3.json()).order;

    // Attempt immediate resend without override
    const cooldownRes = await fetch(`${API_BASE}/api/orders/${order3.id}/resend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceOverride: false }),
    });
    const cooldownData = await cooldownRes.json();
    record(18, 'Resend Cooldown Enforcement (30 min cooldown limit)', cooldownRes.status === 429 && cooldownData.success === false, `Blocked with: "${cooldownData.message}" (Remaining: ${cooldownData.cooldownRemainingMinutes} mins)`);

    // Attempt resend with forceOverride: true
    const overrideRes = await fetch(`${API_BASE}/api/orders/${order3.id}/resend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceOverride: true }),
    });
    const overrideData = await overrideRes.json();
    record(19, 'Resend Force Override (Admin Bypass)', overrideRes.status === 200 && overrideData.success === true, `Message: "${overrideData.message}"`);

    console.log('\n====================================================');
    const allPassed = results.every(r => r.passed);
    console.log(`  FINAL VERIFICATION RESULT: ${allPassed ? 'ALL 19 TESTS PASSED' : 'FAILURES ENCOUNTERED'}`);
    console.log('====================================================\n');

  } catch (err) {
    console.error('Fatal verification error:', err);
  }
}

runVerification();
