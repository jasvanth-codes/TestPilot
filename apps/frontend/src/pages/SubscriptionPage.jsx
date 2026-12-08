import { useEffect, useState } from 'react';
import { CreditCard, Check, Zap, Shield, AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import api from '../services/api';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function UsageMeter({ label, used, limit, unit = '' }) {
  const pct = Math.min(100, Math.round(((used || 0) / Math.max(1, limit || 1)) * 100));
  const barColor = pct >= 90 ? '#dc2626' : pct >= 70 ? '#d97706' : '#0284c7';

  return (
    <div style={{ padding: 14, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
        <span>{label}</span>
        <span>{used} / {limit} {unit}</span>
      </div>
      <div style={{ height: 8, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: barColor, transition: 'width 0.25s ease' }} />
      </div>
      <div style={{ fontSize: 11, color: '#64748b', marginTop: 5 }}>{pct}% of current monthly allowance</div>
    </div>
  );
}

export default function SubscriptionPage() {
  const [data, setData] = useState(null);
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadSubscription() {
    try {
      setError('');
      const res = await api.get('/subscription');
      setData(res.data);
      if (res.data.subscription?.billingCycle) {
        setBillingCycle(res.data.subscription.billingCycle);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load subscription details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSubscription();
  }, []);

  async function handleSelectPlan(planName) {
    try {
      setUpdating(true);
      setNotice('');
      setError('');

      if (planName === 'Free') {
        const res = await api.post('/subscription/plan', { plan: 'Free', billingCycle });
        setData(res.data);
        setNotice(res.data.message || 'Switched to Free Starter plan.');
        return;
      }

      // Initiate Razorpay order (falls back cleanly to sandbox when RAZORPAY_KEY_ID is unset)
      const orderRes = await api.post('/subscription/razorpay/order', { billingCycle });
      if (orderRes.data?.mode === 'sandbox') {
        const res = await api.post('/subscription/plan', { plan: 'Pro', billingCycle });
        setData(res.data);
        setNotice(`${res.data.message} (Sandbox mode — add RAZORPAY_KEY_ID in .env to enable live UPI/Card checkout)`);
        return;
      }

      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setError('Unable to load Razorpay Checkout script. Check your internet connection.');
        return;
      }

      const { keyId, orderId, amount, currency, customer } = orderRes.data;
      const options = {
        key: keyId,
        amount,
        currency,
        name: 'TestPilot SaaS',
        description: `Pro Agency Plan (${billingCycle === 'annual' ? 'Annual' : 'Monthly'})`,
        order_id: orderId,
        prefill: {
          name: customer?.name || '',
          email: customer?.email || ''
        },
        theme: { color: '#0284c7' },
        handler: async function (response) {
          try {
            const verifyRes = await api.post('/subscription/razorpay/verify', {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              billingCycle
            });
            setData(verifyRes.data);
            setNotice(verifyRes.data.message || 'Payment verified! Pro Agency activated.');
          } catch (verifyErr) {
            setError(verifyErr.response?.data?.message || 'Payment signature verification failed.');
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        setError(resp.error?.description || 'Payment failed or was cancelled.');
      });
      rzp.open();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to process subscription request.');
    } finally {
      setUpdating(false);
    }
  }

  if (loading) {
    return <div className="page-container"><p>Loading Subscription & Usage...</p></div>;
  }

  const currentPlan = data?.subscription?.plan || 'Free';
  const isLiveGateway = data?.paymentGateway === 'razorpay_live';
  const usage = data?.usage || { projectsUsed: 0, projectsLimit: 3, monthlyScansUsed: 0, monthlyScansLimit: 25 };

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Subscription & Usage Limits</h1>
          <p style={{ color: '#64748b', marginTop: 4 }}>
            Track active website slots, monthly automated inspection runs, and manage your SaaS plan tier
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: 4, borderRadius: 8 }}>
          <button
            className={`btn btn-sm ${billingCycle === 'monthly' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setBillingCycle('monthly')}
          >
            Monthly
          </button>
          <button
            className={`btn btn-sm ${billingCycle === 'annual' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setBillingCycle('annual')}
          >
            Annual (Save 20%)
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-banner error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}
      {notice && (
        <div style={{ marginBottom: 16, background: '#ecfdf5', color: '#065f46', padding: '10px 14px', borderRadius: 8, border: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} /> <span>{notice}</span>
        </div>
      )}

      {/* Current Usage Overview */}
      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CreditCard size={18} color="#0284c7" /> Active Plan: <strong>{currentPlan}</strong>
          </h2>
          <span style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Lock size={13} /> Billing Mode: <strong>{isLiveGateway ? 'Razorpay Live Checkout (UPI / Cards)' : 'Local Sandbox Mode'}</strong>
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <UsageMeter label="Monitored Websites" used={usage.projectsUsed} limit={usage.projectsLimit} unit="sites" />
          <UsageMeter label="Monthly Automated Scans" used={usage.monthlyScansUsed} limit={usage.monthlyScansLimit} unit="runs" />
        </div>
      </div>

      {/* Plan Comparison Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 20 }}>
        {/* Free Tier */}
        <div className="card" style={{ padding: 22, border: currentPlan === 'Free' ? '2px solid #0284c7' : '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={18} color="#0284c7" /> Free Starter
            </h3>
            {currentPlan === 'Free' && (
              <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#e0f2fe', color: '#0369a1' }}>
                CURRENT PLAN
              </span>
            )}
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, margin: '10px 0' }}>
            ₹0 <span style={{ fontSize: 13, fontWeight: 400, color: '#64748b' }}>/ month</span>
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: '14px 0 20px', fontSize: 13, color: '#334155', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li><Check size={14} color="#16a34a" /> Up to 3 monitored websites</li>
            <li><Check size={14} color="#16a34a" /> 25 automated 24-point scans / month</li>
            <li><Check size={14} color="#16a34a" /> 30 & 60-minute uptime monitoring</li>
            <li><Check size={14} color="#16a34a" /> Email alerts & AI root-cause diagnostics</li>
          </ul>
          <button
            className={`btn ${currentPlan === 'Free' ? 'btn-secondary' : 'btn-primary'}`}
            style={{ width: '100%' }}
            disabled={currentPlan === 'Free' || updating}
            onClick={() => handleSelectPlan('Free')}
          >
            {currentPlan === 'Free' ? 'Active Plan' : 'Downgrade to Free'}
          </button>
        </div>

        {/* Pro Tier */}
        <div className="card" style={{ padding: 22, border: currentPlan === 'Pro' ? '2px solid #10b981' : '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Zap size={18} color="#10b981" /> Pro Agency
            </h3>
            {currentPlan === 'Pro' && (
              <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#dcfce7', color: '#166534' }}>
                CURRENT PLAN
              </span>
            )}
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, margin: '10px 0' }}>
            ₹{billingCycle === 'annual' ? '399' : '499'}{' '}
            <span style={{ fontSize: 13, fontWeight: 400, color: '#64748b' }}>
              / month {billingCycle === 'annual' ? '(billed ₹4,790/yr)' : ''}
            </span>
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: '14px 0 20px', fontSize: 13, color: '#334155', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li><Check size={14} color="#16a34a" /> Up to 25 monitored websites</li>
            <li><Check size={14} color="#16a34a" /> 500 automated 24-point scans / month</li>
            <li><Check size={14} color="#16a34a" /> High-frequency 5 & 15-minute uptime checks</li>
            <li><Check size={14} color="#16a34a" /> Visual regression baselines & multi-role team collaboration</li>
          </ul>
          <button
            className={`btn ${currentPlan === 'Pro' ? 'btn-secondary' : 'btn-primary'}`}
            style={{ width: '100%' }}
            disabled={currentPlan === 'Pro' || updating}
            onClick={() => handleSelectPlan('Pro')}
          >
            {currentPlan === 'Pro'
              ? 'Active Plan'
              : isLiveGateway
              ? `Pay ₹${billingCycle === 'annual' ? '4,790' : '499'} via Razorpay`
              : 'Upgrade to Pro (Sandbox)'}
          </button>
        </div>
      </div>
    </div>
  );
}

