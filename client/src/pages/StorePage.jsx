import React, { useEffect, useState } from 'react';
import { ShoppingBag, HeartHandshake, Tv, Receipt, Truck, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

export default function StorePage() {
  const { user, stats, refreshMe, showToast, setAuthModalOpen } = useApp();
  const [books, setBooks] = useState([]);
  const [orders, setOrders] = useState([]);
  const [adInfo, setAdInfo] = useState(null);
  const [shippingAddress, setShippingAddress] = useState('Москва, ул. Арбат, д. 12, кв. 45');
  const [donationAmount, setDonationAmount] = useState(300);
  const [adModal, setAdModal] = useState(null);
  const [adCountdown, setAdCountdown] = useState(5);

  const load = async () => {
    const bRes = await apiRequest('/books');
    setBooks(bRes.books || []);
    if (user) {
      const [oRes, aRes] = await Promise.all([apiRequest('/store/orders/me'), apiRequest('/ads/campaigns')]);
      setOrders(oRes.orders || []);
      setAdInfo(aRes);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  // Voluntary Ad Countdown Timer
  useEffect(() => {
    if (!adModal || adCountdown <= 0) return;
    const t = setTimeout(() => setAdCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [adModal, adCountdown]);

  const handleOrder = async (book, orderType) => {
    if (!user) return setAuthModalOpen(true);
    try {
      const res = await apiRequest('/store/orders', {
        method: 'POST',
        body: {
          book_id: book.id,
          author_id: book.author_id,
          order_type: orderType,
          custom_amount_rub: orderType === 'donation' ? Number(donationAmount) : 0,
          shipping_address: orderType === 'print' || orderType === 'collector' ? shippingAddress : '',
        },
      });
      showToast(`Готово! Чек ${res.order.receipt_code}. Доход автора: ${res.order.author_payout_rub} ₽.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const updateAdLimit = async (limit) => {
    if (!user) return setAuthModalOpen(true);
    await apiRequest('/auth/preferences', { method: 'PATCH', body: { voluntary_ad_daily_limit: limit } });
    await refreshMe();
    await load();
    showToast(`Лимит добровольной рекламы обновлён: ${limit} рол./день`, 'success');
  };

  const openVoluntaryAd = (book) => {
    if (!user) return setAuthModalOpen(true);
    if (!adInfo || adInfo.daily_limit === 0) {
      return showToast('В настройках выбран лимит 0 роликов. Выберите 1, 3 или 5 роликов в день, чтобы добровольно поддержать автора.', 'info');
    }
    if (adInfo.remaining_today <= 0) {
      return showToast('Дневной лимит добровольных просмотров на сегодня уже достигнут!', 'info');
    }
    const camp = adInfo.campaigns[Math.floor(Math.random() * adInfo.campaigns.length)];
    setAdCountdown(camp.durationSec);
    setAdModal({ book, camp });
  };

  const finishVoluntaryAd = async () => {
    try {
      const res = await apiRequest('/ads/watch', {
        method: 'POST',
        body: { author_id: adModal.book.author_id, book_id: adModal.book.id, campaign_title: adModal.camp.title },
      });
      setAdModal(null);
      await refreshMe();
      await load();
      showToast(`Спасибо! Засчитан добровольный просмотр (+~${res.estimated_author_credit_rub} ₽ в поддержку автора).`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
      setAdModal(null);
    }
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Магазин книг и добровольная поддержка авторов</h1>
          <p className="section-sub">Электронные издания, предзаказы печатных тиражей, донаты с прозрачной комиссией и добровольная реклама по вашему выбору</p>
        </div>
        <span className="badge badge-warning">Демо-биллинг · Коммерческий эквайринг и печать в Версии 4</span>
      </div>

      {/* Voluntary Ad Support Section (Section 9) */}
      <section className="card" style={{ marginBottom: 24, borderColor: 'var(--accent-2)' }}>
        <div className="between" style={{ marginBottom: 12 }}>
          <div>
            <span className="badge badge-cyan" style={{ marginBottom: 6 }}>Раздел «Поддержать автора просмотром рекламы»</span>
            <h2 className="row"><Tv size={20} color="var(--accent-2)" /> Добровольная реклама — вы управляете лимитом</h2>
            <p className="muted" style={{ fontSize: '0.86rem', marginTop: 4 }}>
              Реклама <strong>никогда</strong> не запускается неожиданно во время чтения, диалогов или кульминаций. Вы сами решаете, сколько роликов готовы посмотреть в день.
            </p>
          </div>
          {adInfo && (
            <div className="stat-card" style={{ minWidth: 210, textAlign: 'right' }}>
              <div className="muted" style={{ fontSize: '0.78rem' }}>Сегодня просмотрено</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                {adInfo.watched_today} / {adInfo.daily_limit}
              </div>
              <div className="muted" style={{ fontSize: '0.76rem' }}>
                Ваш вклад (демо): ~{stats?.estimated_ad_support_rub || 0} ₽
              </div>
            </div>
          )}
        </div>

        <div className="between">
          <div className="row">
            <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>Ваш дневной лимит:</span>
            {[0, 1, 3, 5, 10].map((n) => (
              <button
                key={n}
                className={`chip ${user?.voluntary_ad_daily_limit === n ? 'selected' : ''}`}
                onClick={() => updateAdLimit(n)}
              >
                {n === 0 ? '0 (без рекламы)' : `${n} рол./день`}
              </button>
            ))}
          </div>
          {books[0] && (
            <button className="btn btn-secondary btn-sm" onClick={() => openVoluntaryAd(books[0])}>
              <Tv size={14} /> Посмотреть ролик в поддержку «{books[0].author?.display_name}»
            </button>
          )}
        </div>
      </section>

      {/* Store Catalog */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="grid-2">
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="row"><Truck size={14} /> Адрес доставки для печатных / коллекционных экземпляров</label>
            <input className="input" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="row"><HeartHandshake size={14} /> Сумма добровольного доната автору (₽, комиссия всего 5%)</label>
            <input className="input" type="number" min="50" step="50" value={donationAmount} onChange={(e) => setDonationAmount(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 28 }}>
        {books.map((book) => {
          const ebookAuthor = Math.round(book.price_ebook * 0.85);
          const printCost = Math.round(book.price_print * 0.42);
          const printAuthor = Math.round((book.price_print - printCost) * 0.85);
          return (
            <div key={book.id} className="card">
              <div className="row" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
                <div style={{ width: 64, height: 84, borderRadius: 10, background: book.cover_gradient, display: 'grid', placeItems: 'center', fontSize: '1.8rem', flexShrink: 0 }}>
                  {book.cover_emoji}
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={{ fontSize: '1.08rem', fontWeight: 800 }}>{book.title}</h3>
                  <div className="muted" style={{ fontSize: '0.84rem' }}>Автор: {book.author?.display_name}</div>
                  {book.print_edition_info && (
                    <div className="muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>{book.print_edition_info}</div>
                  )}
                </div>
              </div>

              <div className="stat-card" style={{ fontSize: '0.8rem', marginBottom: 12 }}>
                <div className="row" style={{ fontWeight: 700, marginBottom: 4 }}>
                  <Info size={13} color="var(--accent)" /> Прозрачное распределение дохода
                </div>
                {book.price_ebook > 0 ? (
                  <div className="muted">
                    Электронная книга {book.price_ebook} ₽ → <strong>{ebookAuthor} ₽ (85%) автору</strong>, {book.price_ebook - ebookAuthor} ₽ (15%) платформе.
                  </div>
                ) : (
                  <div className="muted">Электронная версия доступна бесплатно — вы можете поддержать автора донатом или просмотром рекламы.</div>
                )}
                {book.print_available && (
                  <div className="muted" style={{ marginTop: 4 }}>
                    Печатный экземпляр {book.price_print} ₽ → печать/доставка ~{printCost} ₽, <strong>{printAuthor} ₽ автору</strong>.
                  </div>
                )}
              </div>

              <div className="row">
                {book.price_ebook > 0 && (
                  <button className="btn btn-primary btn-sm" onClick={() => handleOrder(book, 'ebook')}>
                    <ShoppingBag size={14} /> eBook · {book.price_ebook} ₽
                  </button>
                )}
                {book.print_available && (
                  <button className="btn btn-sm" onClick={() => handleOrder(book, 'print')}>
                    <Truck size={14} /> Печатная · {book.price_print} ₽
                  </button>
                )}
                <button className="btn btn-sm btn-success" onClick={() => handleOrder(book, 'donation')}>
                  <HeartHandshake size={14} /> Донат {donationAmount} ₽
                </button>
                <button className="btn btn-sm btn-secondary" onClick={() => openVoluntaryAd(book)}>
                  <Tv size={14} /> Реклама
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Order History & Electronic Receipts */}
      <section className="card">
        <h2 className="row" style={{ marginBottom: 12 }}><Receipt size={19} color="var(--accent)" /> История заказов и электронные чеки ({orders.length})</h2>
        {orders.length === 0 ? (
          <p className="muted">У вас пока нет покупок или донатов.</p>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="between" style={{ padding: '12px 0', borderBottom: '1px solid var(--border)', fontSize: '0.88rem' }}>
              <div>
                <strong>{o.book_title || 'Поддержка автора'}</strong>{' '}
                <span className="badge badge-accent">{o.order_type}</span>{' '}
                <span className="muted">· Чек <code>{o.receipt_code}</code></span>
                <div className="muted" style={{ fontSize: '0.78rem', marginTop: 3 }}>
                  Автор: {o.author_name} (доход автора: {o.author_payout_rub} ₽ · комиссия: {o.platform_fee_rub} ₽{o.print_cost_rub > 0 ? ` · печать: ${o.print_cost_rub} ₽` : ''})
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800 }}>{o.amount_rub} ₽</div>
                <span className="badge badge-success"><CheckCircle2 size={11} /> Оформлено</span>
              </div>
            </div>
          ))
        )}
      </section>

      {/* Voluntary Ad Modal */}
      {adModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="between" style={{ marginBottom: 12 }}>
              <span className="badge badge-warning">Реклама · Добровольный просмотр</span>
              <span className="muted" style={{ fontSize: '0.82rem' }}>{adModal.camp.sponsor}</span>
            </div>
            <div
              style={{
                borderRadius: 14,
                padding: 28,
                background: 'linear-gradient(135deg, #1e1b4b, #4c1d95, #0e7490)',
                color: '#fff',
                textAlign: 'center',
                marginBottom: 16,
              }}
            >
              <Sparkles size={32} style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: '1.15rem', marginBottom: 8 }}>{adModal.camp.title}</h3>
              <p style={{ fontSize: '0.86rem', opacity: 0.9 }}>
                Вы добровольно поддерживаете автора <strong>{adModal.book.author?.display_name}</strong>.
              </p>
            </div>
            <div className="between">
              <button className="btn btn-sm" onClick={() => setAdModal(null)}>Отменить</button>
              <button className="btn btn-primary" disabled={adCountdown > 0} onClick={finishVoluntaryAd}>
                {adCountdown > 0 ? `Засчитать поддержку через ${adCountdown} сек…` : 'Подтвердить просмотр и поддержать автора'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
