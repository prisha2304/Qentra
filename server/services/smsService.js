/**
 * SMS provider abstraction supporting MSG91 in production and a clearly labelled
 * development-only mock provider when credentials are not configured.
 * Never logs or returns plaintext OTP values.
 */

export const isSmsConfigured = () => {
  const provider = String(process.env.SMS_PROVIDER || '').trim().toLowerCase();
  return (
    provider === 'msg91' &&
    Boolean(process.env.MSG91_AUTH_KEY) &&
    Boolean(process.env.MSG91_TEMPLATE_ID)
  );
};

export const getSmsProviderStatus = () => {
  if (isSmsConfigured()) {
    return { configured: true, provider: 'msg91', mode: 'live' };
  }
  if (process.env.NODE_ENV === 'production') {
    return { configured: false, provider: 'unconfigured', mode: 'disabled' };
  }
  return { configured: false, provider: 'dev-mock', mode: 'development-mock' };
};

export const sendOtpSms = async ({ phone, otp }) => {
  const isProd = process.env.NODE_ENV === 'production';

  if (isSmsConfigured()) {
    const mobile = phone.replace(/^\+/, '');
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey: process.env.MSG91_AUTH_KEY,
      },
      body: JSON.stringify({
        template_id: process.env.MSG91_TEMPLATE_ID,
        mobile,
        otp,
      }),
    });

    if (!res.ok) {
      throw new Error('SMS provider failed to dispatch verification code');
    }

    return { provider: 'msg91', mocked: false };
  }

  if (isProd) {
    throw new Error('SMS verification service is not configured for production');
  }

  // Development-only mock provider: never log or expose the OTP value.
  return { provider: 'dev-mock', mocked: true };
};
