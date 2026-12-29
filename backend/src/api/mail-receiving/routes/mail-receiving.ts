export default {
  routes: [{
    method: 'POST',
    path: '/v1/webhooks/resend-receiving',
    handler: 'mail-receiving.receive',
    // Resend signs the raw body. Website login tokens must not be required.
    config: { auth: false },
  }],
};
