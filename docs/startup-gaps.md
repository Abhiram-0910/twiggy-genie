# Before serving real customers

Twiggy Genie uses the contest catalogue and a simulated delivery. It records an approved basket and applies the catalogue's dietary labels. Six areas need work before accepting a real order.

1. **Real restaurants and food information.** Onboard kitchens that can maintain prices, stock, hours and ingredients. Verify dietary and allergen labels with each kitchen, including how it handles cross-contact. Decide what the service does when a kitchen cannot confirm a label.
2. **Payments.** Integrate a payment provider, reconcile payment and order state and define when to charge. Handle duplicate requests, failed payments, refunds and receipts before taking money.
3. **Delivery.** Connect kitchen acceptance to courier dispatch. Validate delivery addresses and coverage. Replace the catalogue estimate and simulated order states with kitchen and courier updates.
4. **Support.** Give customers a staffed channel for late orders, missing dishes, cancellations, refunds and food safety concerns. Assign responsibility for each case to Twiggy, the kitchen or the delivery partner.
5. **Privacy.** Decide what address, allergy, conversation and voice information is collected and how long it is kept. Make access and deletion possible. Review provider data handling and publish terms before transmitting customer details to a model or a speech service.
6. **Cost per completed order.** Measure model calls, retries, hosting, database, payments, delivery and support on a limited pilot. The contest eval reports model rupees for test conversations. It supplies no measure of the cost of delivering a real order.
