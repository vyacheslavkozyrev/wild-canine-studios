/* Wild Canine Studios — prototype behaviour (F-02, revision 2). No back end: sample data from data.js and policies.js, order state in sessionStorage. */
(function () {
  const W = window.WCS;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const params = new URLSearchParams(location.search);
  const money = n => "$" + n;
  const serviceById = id => W.services.find(s => s.id === id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const placeholder = text => `<span class="placeholder"><span class="ph-tag">Placeholder</span> ${text}</span>`;

  /* ---------- Shared frame ---------- */
  const NAV = [["portfolio", "portfolio.html", "Portfolio"], ["services", "services.html", "Services"], ["about", "about.html", "About"], ["reviews", "reviews.html", "Reviews"], ["faq", "faq.html", "FAQ"], ["contact", "contact.html", "Contact"]];
  const POLICIES = [["booking", "Booking policies"], ["rules", "Session rules and safety"], ["liability", "Liability"], ["release", "Photo release"], ["gallery", "Gallery and download rules"], ["reviews", "Review policy"], ["terms", "Site terms"], ["privacy", "Privacy policy"]];
  const langSwitch = () => '<div class="lang" role="group" aria-label="Language"><button type="button" aria-pressed="true">EN</button><button type="button" aria-pressed="false" data-soon aria-label="Español (coming soon)" title="Español: coming soon">ES</button></div>';

  function frame() {
    const current = document.body.dataset.nav || "";
    const links = NAV.map(([id, href, label]) => `<a href="${href}"${id === current ? ' aria-current="page"' : ""}>${label}</a>`).join("");
    document.body.insertAdjacentHTML("afterbegin", `
      <a class="skip" href="#main">Skip to content</a>
      <header class="site-header">
        <div class="wrap">
          <a class="brand" href="index.html" aria-label="Wild Canine Studios, home">
            <img src="assets/mark.svg" alt="">
            <span><span class="brand-name">Wild Canine</span><span class="brand-sub">STUDIOS</span></span>
          </a>
          <nav class="nav" aria-label="Main">${links}
            <div class="mobile-extra"><a class="btn btn-primary" href="request.html">Book a session</a>${langSwitch()}</div>
          </nav>
          ${langSwitch()}
          <a class="btn btn-primary header-cta" href="request.html">Book a session</a>
          <button class="btn btn-secondary btn-small menu-btn" type="button" aria-expanded="false">Menu</button>
        </div>
      </header>`);
    const main = $("main");
    if (main) main.id = "main";
    document.body.insertAdjacentHTML("beforeend", `
      <footer class="site-footer">
        <div class="wrap footer-grid">
          <div>
            <img src="assets/logo-on-dark.svg" alt="Wild Canine Studios" width="240">
            <p class="small" style="margin-top:16px">Calm handling of dogs and fast delivery. Photos by Timofey.</p>
          </div>
          <div>
            <h3>Where we shoot</h3>
            <p class="small">${W.area}. Parks, forest preserves, your backyard: anywhere your dog feels at home.</p>
          </div>
          <div>
            <h3>Say hello</h3>
            <p class="small"><a href="mailto:${W.email}">${W.email}</a></p>
            <p class="small">Phone: <span class="ph-dark">Placeholder: to be added</span><br>Instagram: <span class="ph-dark">Placeholder: to be added</span></p>
          </div>
          <div>
            <h3>Policies</h3>
            <ul class="footer-links small">${POLICIES.map(([id, name]) => `<li><a href="policy.html?p=${id}">${name}</a></li>`).join("")}</ul>
          </div>
        </div>
      </footer>
      <div class="proto-note">Prototype · sample data · <a href="map.html">All screens</a></div>
      <div class="toast" role="status" aria-live="polite"></div>`);

    const header = $(".site-header");
    $(".menu-btn").addEventListener("click", e => {
      const open = header.classList.toggle("menu-open");
      e.currentTarget.setAttribute("aria-expanded", String(open));
      e.currentTarget.textContent = open ? "Close" : "Menu";
    });
    $$("[data-soon]").forEach(b => b.addEventListener("click", () => toast("La versión en español llegará pronto. (The Spanish version is coming soon.)")));
    $$("[data-placeholder]").forEach(el => (el.innerHTML = placeholder(el.dataset.placeholder)));
  }

  let toastTimer;
  function toast(text) {
    const t = $(".toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  /* Keeps Tab and Shift+Tab inside an open dialog or the larger view. */
  function keepFocusIn(box, e) {
    if (e.key !== "Tab") return;
    const f = $$("button, a[href], input", box).filter(x => !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  const watermark = () => '<div class="wm" aria-hidden="true"><img src="assets/watermark.svg" alt=""></div>';

  /* ---------- Service cards (home and services page) ---------- */
  function serviceCards(el) {
    el.innerHTML = W.services.map(s => `
      <article class="card package${s.id === "standard" ? " featured" : ""}">
        <h3>${s.name}</h3><div class="price">${money(s.price)}</div><p class="muted small">${s.length}${s.id === "holiday" ? " · holiday dates only" : ""}</p>
        <ul><li>${s.photos} edited digital photos of your choice</li><li>${s.blurb}</li><li>Private online gallery, open for 60 days</li></ul>
        <a class="btn ${s.id === "standard" ? "btn-primary" : "btn-secondary"}" href="request.html?service=${s.id}">Book ${s.name}</a>
      </article>`).join("");
  }

  /* ---------- Lightbox ---------- */
  function lightbox(photos, start, withMark, choose) {
    let i = start;
    let box = $(".lightbox");
    if (!box) {
      document.body.insertAdjacentHTML("beforeend", `
        <div class="lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer">
          <figure><img alt=""><div class="wm-slot"></div></figure>
          <button class="lb-btn lb-close" type="button" aria-label="Close">×</button>
          <button class="lb-btn lb-prev" type="button" aria-label="Previous photo">‹</button>
          <button class="lb-btn lb-next" type="button" aria-label="Next photo">›</button>
          <div class="lb-count"></div>
          <button class="select-btn lb-choose" type="button" aria-pressed="false" hidden><span class="box" aria-hidden="true"></span><span class="lbl">Choose</span></button>
        </div>`);
      box = $(".lightbox");
    }
    const show = () => {
      $("figure img", box).src = W.photo(photos[i]);
      $("figure img", box).alt = W.alt(photos[i]);
      $(".wm-slot", box).innerHTML = withMark ? watermark() : "";
      $(".lb-count", box).textContent = (i + 1) + " / " + photos.length;
      const c = $(".lb-choose", box);
      c.hidden = !choose;
      if (choose) {
        const on = choose.isOn(photos[i]);
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", String(on));
        $(".lbl", c).textContent = on ? "Chosen" : "Choose";
      }
    };
    W.lightboxRefresh = show;
    const opener = document.activeElement;
    const close = () => { box.classList.remove("open"); document.removeEventListener("keydown", keys); if (opener && opener.focus) opener.focus(); };
    const keys = e => { if ($(".dialog.open")) return; keepFocusIn(box, e); if (e.key === "Escape") close(); if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); };
    const step = d => { i = (i + d + photos.length) % photos.length; show(); };
    $(".lb-close", box).onclick = close;
    $(".lb-prev", box).onclick = () => step(-1);
    $(".lb-next", box).onclick = () => step(1);
    $(".lb-choose", box).onclick = () => { if (choose) choose.toggle(photos[i]); };
    box.onclick = e => { if (e.target === box) close(); };
    document.addEventListener("keydown", keys);
    show();
    box.classList.add("open");
    $(".lb-close", box).focus();
  }

  /* ---------- Order state (gallery → payment → download) ---------- */
  const ORDER_KEY = "wcs-order-2";
  const loadOrder = () => JSON.parse(sessionStorage.getItem(ORDER_KEY) || "null") || { selected: [], extrasOk: false, referral: false };
  const saveOrder = o => sessionStorage.setItem(ORDER_KEY, JSON.stringify(o));
  function totals(o) {
    const s = serviceById(W.session.service);
    const extras = Math.max(0, o.selected.length - s.photos);
    const discount = o.referral ? Math.round(s.price * W.referralRate) : 0;
    return { s, extras, discount, extrasCost: extras * W.extraPhoto, balance: s.price - discount - W.deposit + extras * W.extraPhoto };
  }

  /* ---------- Form helpers ---------- */
  function formErrors(form, rules) {
    const summary = $("#error-summary");
    let tried = false;
    const check = () => {
      const wrong = [];
      $$("[data-field]", form).forEach(f => f.classList.remove("has-error"));
      rules().forEach(r => {
        if (r.when && !r.when()) return;
        if (r.ok()) return;
        const field = form.querySelector(`[data-field="${r.f}"]`);
        if (field) { field.classList.add("has-error"); $(".error-text", field).textContent = r.msg; }
        wrong.push(r);
      });
      summary.hidden = !wrong.length;
      $("ul", summary).innerHTML = wrong.map(r => `<li><a href="#f-${r.f}">${r.msg}</a></li>`).join("");
      return wrong;
    };
    const live = () => { if (tried) check(); };
    form.addEventListener("change", live);
    form.addEventListener("input", live);
    return () => { tried = true; const wrong = check(); if (wrong.length) summary.focus(); return wrong.length === 0; };
  }
  const val = (form, name) => { const el = form.elements[name]; return el && el.value !== undefined ? String(el.value).trim() : ""; };
  const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const today = () => new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  /* ---------- Release section (booking form and the other adult's page) ---------- */
  function releaseBlock(form) {
    $$(".today", form).forEach(el => (el.textContent = today()));
    const partner = form.elements.partner;
    const partnerField = $("[data-field=partnerName]", form);
    const sync = () => { partnerField.hidden = !partner.checked; };
    partner.addEventListener("change", sync);
    sync();
    return [
      { f: "release", msg: "Choose how photos from this session may be used.", ok: () => !!form.querySelector("input[name=release]:checked") },
      { f: "partnerName", msg: "Name the partner or shelter, or untick partner sharing.", when: () => partner.checked, ok: () => val(form, "partnerName") },
      { f: "adult", msg: "Confirm that you are 18 or older.", ok: () => form.elements.adult.checked },
      { f: "signature", msg: "Type your full name (first and last) to sign.", ok: () => val(form, "signature").split(/\s+/).filter(Boolean).length >= 2 }
    ];
  }

  const photoTiles = list => list.map((n, i) => `
    <div class="photo"><img src="${W.photo(n)}" alt="${esc(W.alt(n))}" loading="lazy">
      <button class="photo-open" type="button" data-i="${i}" aria-label="Open larger: ${esc(W.alt(n))}"></button></div>`).join("");

  /* ---------- Pages ---------- */
  const pages = {
    home() {
      serviceCards($("#service-cards"));
      $("#best").innerHTML = photoTiles(W.best);
      $$("#best .photo-open").forEach(b => b.addEventListener("click", () => lightbox(W.best, +b.dataset.i, false)));
    },

    services() { serviceCards($("#service-cards")); },

    portfolio() {
      const all = Object.keys(W.photos).map(Number);
      const grid = $("#p-grid"), empty = $("#p-empty");
      const show = id => {
        $$("#filters button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.f === id)));
        const list = id === "all" || id === "dogs" ? all : [];
        $("#p-count").textContent = list.length ? list.length + " photos" : "";
        empty.hidden = list.length > 0;
        if (!list.length) $("#p-empty-name").textContent = W.filters.find(x => x.id === id).name;
        grid.innerHTML = photoTiles(list);
        $$(".photo-open", grid).forEach(b => b.addEventListener("click", () => lightbox(list, +b.dataset.i, false)));
        history.replaceState(null, "", id === "all" ? "portfolio.html" : "portfolio.html?f=" + id);
      };
      $("#filters").innerHTML = [{ id: "all", name: "All" }].concat(W.filters).map(f => `<button type="button" data-f="${f.id}" aria-pressed="false">${f.name}</button>`).join("");
      $$("#filters button").forEach(b => b.addEventListener("click", () => show(b.dataset.f)));
      $("#p-show-all").addEventListener("click", () => { show("all"); $('#filters button[data-f="all"]').focus(); });
      const start = params.get("f");
      show(W.filters.some(f => f.id === start) ? start : "all");
    },

    request() {
      const form = $("#request-form");
      const pre = params.get("service");
      if (pre && form.querySelector(`input[name=service][value=${pre}]`)) form.querySelector(`input[name=service][value=${pre}]`).checked = true;

      /* Holiday slots */
      $("#slots").innerHTML = W.holiday.days.map(d => `
        <div class="slot-day"><strong>${d.label}</strong><div class="slot-row">${d.slots.map(t => {
          const taken = d.taken.includes(t);
          return `<label class="slot${taken ? " is-taken" : ""}"><input type="radio" name="slot" value="${d.date} ${t}"${taken ? " disabled" : ""}><span><span class="sr">${d.label}, </span><span class="slot-time">${t} AM</span>${taken ? '<span class="slot-note">&nbsp;· taken</span>' : ""}</span></label>`;
        }).join("")}</div></div>`).join("");
      const service = () => (form.querySelector("input[name=service]:checked") || {}).value;
      const syncService = () => {
        const h = service() === "holiday";
        $("#when-holiday").hidden = !h;
        $("#when-dates").hidden = h;
      };
      form.addEventListener("change", e => { if (e.target.name === "service") syncService(); });
      syncService();

      const min = new Date(); min.setMinutes(min.getMinutes() - min.getTimezoneOffset());
      ["date1", "date2", "date3"].forEach(n => (form.elements[n].min = min.toISOString().slice(0, 10)));

      /* Pets */
      let petCount = 0;
      const renumberPets = () => $$(".pet .pet-head strong").forEach((s, k) => (s.textContent = "Pet " + (k + 1)));
      const addPet = () => {
        const i = petCount++;
        $("#pets").insertAdjacentHTML("beforeend", `
          <div class="pet card-inset" data-pet="${i}">
            <div class="pet-head"><strong>Pet</strong>${i ? `<button class="btn btn-ghost btn-small" type="button" data-remove="${i}">Remove this pet</button>` : ""}</div>
            <div class="row-3">
              <div class="field" data-field="petName${i}"><label for="f-petName${i}">Name <span class="req" aria-hidden="true">*</span></label><input type="text" id="f-petName${i}" name="petName${i}"><span class="error-text"></span></div>
              <div class="field" data-field="petBreed${i}"><label for="f-petBreed${i}">Breed or kind <span class="req" aria-hidden="true">*</span></label><input type="text" id="f-petBreed${i}" name="petBreed${i}" placeholder="e.g. Husky mix"><span class="error-text"></span></div>
              <div class="field" data-field="petAge${i}"><label for="f-petAge${i}">Age <span class="req" aria-hidden="true">*</span></label><input type="text" id="f-petAge${i}" name="petAge${i}" placeholder="e.g. 3 years"><span class="error-text"></span></div>
            </div>
          </div>`);
        renumberPets();
        const rm = $(`[data-remove="${i}"]`);
        if (rm) rm.addEventListener("click", () => { $(`[data-pet="${i}"]`).remove(); renumberPets(); $("#add-pet").focus(); });
      };
      addPet();
      $("#add-pet").addEventListener("click", () => { addPet(); $(`#f-petName${petCount - 1}`).focus(); });

      /* Other adults */
      let adultCount = 0;
      $("#add-adult").addEventListener("click", () => {
        const i = adultCount++;
        $("#adults").insertAdjacentHTML("beforeend", `
          <div class="row-2 adult" data-adult="${i}">
            <div class="field" data-field="adultName${i}"><label for="f-adultName${i}">Adult's full name <span class="req" aria-hidden="true">*</span></label><input type="text" id="f-adultName${i}" name="adultName${i}"><span class="error-text"></span></div>
            <div class="field" data-field="adultEmail${i}"><label for="f-adultEmail${i}">Their email <span class="req" aria-hidden="true">*</span></label><span class="inline-row"><input type="email" id="f-adultEmail${i}" name="adultEmail${i}"><button class="btn btn-ghost btn-small" type="button" data-rm-adult="${i}">Remove this adult</button></span><span class="error-text"></span></div>
          </div>`);
        $(`[data-rm-adult="${i}"]`).addEventListener("click", () => { $(`[data-adult="${i}"]`).remove(); $("#add-adult").focus(); });
        $(`#f-adultName${i}`).focus();
      });

      /* Child */
      const child = form.elements.child;
      const syncChild = () => { $("#child-extra").hidden = !child.checked; };
      child.addEventListener("change", syncChild);
      syncChild();

      /* Referral code */
      const codeOk = () => !val(form, "referral") || val(form, "referral").toUpperCase() === W.referralCode;
      const refField = $("[data-field=referral]", form);
      form.elements.referral.addEventListener("input", () => { $("#code-ok").hidden = !(val(form, "referral") && codeOk()); if (codeOk()) refField.classList.remove("has-error"); });
      form.elements.referral.addEventListener("change", () => { if (!codeOk()) { refField.classList.add("has-error"); $(".error-text", refField).textContent = "We don't know this referral code. Check it, or leave it empty."; } });

      const signRules = releaseBlock(form);
      const notHoliday = () => service() !== "holiday";
      const timeRules = n => [
        { f: "date" + n, msg: `Choose preferred date ${n}, or clear its time.`, when: notHoliday, ok: () => val(form, "date" + n) || !val(form, "time" + n) },
        { f: "time" + n, msg: `Choose a time for preferred date ${n}, or clear that date.`, when: notHoliday, ok: () => val(form, "time" + n) || !val(form, "date" + n) }
      ];
      const rules = () => [
        { f: "service", msg: "Choose a service.", ok: () => !!service() },
        { f: "slot", msg: "Choose a free holiday slot.", when: () => service() === "holiday", ok: () => !!form.querySelector("input[name=slot]:checked") },
        { f: "date1", msg: "Choose at least one preferred date.", when: notHoliday, ok: () => val(form, "date1") },
        { f: "time1", msg: "Choose a time for your first date.", when: notHoliday, ok: () => val(form, "time1") },
        ...timeRules(2), ...timeRules(3),
        { f: "location", msg: "Tell us where the session will be.", ok: () => val(form, "location") },
        { f: "city", msg: "Enter the city.", ok: () => val(form, "city") },
        ...$$(".pet").flatMap(p => { const i = p.dataset.pet; return [
          { f: "petName" + i, msg: "Tell us this pet's name.", ok: () => val(form, "petName" + i) },
          { f: "petBreed" + i, msg: "Tell us this pet's breed or kind.", ok: () => val(form, "petBreed" + i) },
          { f: "petAge" + i, msg: "Tell us this pet's age.", ok: () => val(form, "petAge" + i) }]; }),
        { f: "concerns", msg: "Tell us about any behaviour or health concerns, or write \"None\".", ok: () => val(form, "concerns") },
        { f: "name", msg: "Enter your full name.", ok: () => val(form, "name") },
        { f: "email", msg: "Enter an email address like name@example.com.", ok: () => isEmail(val(form, "email")) },
        { f: "phone", msg: "Enter a phone number with area code, like 847-555-0123.", ok: () => val(form, "phone").replace(/\D/g, "").length >= 10 },
        { f: "referral", msg: "We don't know this referral code. Check it, or leave it empty.", ok: codeOk },
        { f: "rules", msg: "Accept the session rules to continue.", ok: () => form.elements.rules.checked },
        signRules[0], signRules[1],
        { f: "childName", msg: "Enter the child's first name.", when: () => child.checked, ok: () => val(form, "childName") },
        { f: "guardian", msg: "Confirm that you are the child's parent or legal guardian.", when: () => child.checked, ok: () => form.elements.guardian.checked },
        ...$$(".adult").flatMap(a => { const i = a.dataset.adult; return [
          { f: "adultName" + i, msg: "Enter the other adult's full name, or remove the row.", ok: () => val(form, "adultName" + i) },
          { f: "adultEmail" + i, msg: "Enter the other adult's email, so they can sign.", ok: () => isEmail(val(form, "adultEmail" + i)) }]; }),
        signRules[2], signRules[3]
      ];
      const validate = formErrors(form, rules);
      form.addEventListener("submit", e => { e.preventDefault(); if (validate()) location.href = "request-sent.html" + ($$(".adult").length ? "" : "?adults=0"); });
      if (params.get("demo") === "errors") { form.elements.referral.value = "BONES"; form.elements.partner.checked = true; form.elements.partner.dispatchEvent(new Event("change")); validate(); }
    },

    requestSent() { if (params.get("adults") === "0") $("#adults-step").hidden = true; },

    sign() {
      const form = $("#sign-form");
      const signRules = releaseBlock(form);
      const validate = formErrors(form, () => [{ f: "rules", msg: "Accept the session rules to continue.", ok: () => form.elements.rules.checked }, ...signRules]);
      const done = () => { $("#sign-wrap").hidden = true; $("#signed").hidden = false; $("#signed").focus(); };
      form.addEventListener("submit", e => { e.preventDefault(); if (validate()) done(); });
      if (params.get("demo") === "signed") done();
    },

    booking() {
      const b = W.booking, s = serviceById(b.service);
      $("#b-pets").textContent = b.pets;
      $("#b-when").textContent = b.date + " at " + b.time;
      $("#b-where").textContent = b.location;
      $("#b-service").textContent = s.name + " · " + money(s.price) + " · " + s.length + " · " + s.photos + " photos";
      $("#b-release").textContent = b.release;
    },

    galleryPassword() {
      const form = $("#pw-form");
      const field = $("[data-field=password]");
      const wrongText = $(".error-text", field).textContent;
      const fail = msg => { $(".error-text", field).textContent = msg || wrongText; field.classList.add("has-error"); $("#f-password").focus(); };
      form.addEventListener("submit", e => {
        e.preventDefault();
        const v = $("#f-password").value.trim().toUpperCase();
        if (!v) fail("Enter the password from your gallery email.");
        else if (v === W.session.password) location.href = "gallery.html"; else fail();
      });
      if (params.get("demo") === "wrong") { $("#f-password").value = "MAPLE-2025"; fail(); }
    },

    gallery() {
      const S = W.session;
      let o = loadOrder();
      const demo = params.get("demo");
      if (demo === "limit") o = { selected: S.photos.slice(0, 5), extrasOk: false, referral: false };
      if (demo === "fresh") o = { selected: [], extrasOk: false, referral: false };
      if (demo === "referral") o = { selected: S.photos.slice(0, 7), extrasOk: true, referral: true };
      $("#closes").textContent = S.closes;
      $("#g-grid").innerHTML = S.photos.map((n, i) => `
        <div class="photo" data-n="${n}"><img src="${W.photo(n)}" alt="Preview ${i + 1}: ${esc(W.alt(n))}" loading="lazy">${watermark()}
          <span class="photo-number">${i + 1}</span>
          <button class="photo-open" type="button" data-i="${i}" aria-label="View preview ${i + 1} larger"></button>
          <button class="select-btn" type="button" aria-pressed="false"><span class="box" aria-hidden="true"></span><span class="lbl">Choose</span><span class="sr"> preview ${i + 1}</span></button>
        </div>`).join("");

      const dialog = $("#limit-dialog");
      let pending = null, dialogOpener = null;
      const render = () => {
        const t = totals(o);
        $$("#g-grid .photo").forEach(el => {
          const on = o.selected.includes(+el.dataset.n);
          el.classList.toggle("is-selected", on);
          $(".select-btn", el).setAttribute("aria-pressed", String(on));
          $(".select-btn .lbl", el).textContent = on ? "Chosen" : "Choose";
        });
        const count = Math.min(o.selected.length, t.s.photos) + " of " + t.s.photos + " included" + (t.extras ? " + " + t.extras + " extra" : "");
        $("#s-service").textContent = t.s.name;
        $("#s-included").textContent = t.s.photos + " photos";
        $("#s-count").textContent = count;
        $("#m-count").textContent = count;
        $(".meter span").style.width = Math.min(100, (o.selected.length / t.s.photos) * 100) + "%";
        $("#s-price").textContent = money(t.s.price);
        $("#s-discount-row").hidden = !t.discount;
        $("#s-discount-row2").hidden = !t.discount;
        $("#s-discount").textContent = "−" + money(t.discount);
        $("#s-deposit").textContent = "−" + money(W.deposit);
        $("#s-extras").textContent = t.extras ? t.extras + " × $10 = " + money(t.extrasCost) : "$0";
        $("#s-balance").textContent = money(t.balance);
        $$(".pay-amount").forEach(el => (el.textContent = money(t.balance)));
        const none = o.selected.length === 0;
        $$(".pay-btn").forEach(b => b.setAttribute("aria-disabled", String(none)));
        $("#pay-reason").hidden = !none;
        $("#m-reason").hidden = !none;
        $("#m-sub").hidden = none;
        const left = t.s.photos - o.selected.length;
        $("#s-hint").textContent = left > 0 && !none ? "You can choose " + left + " more at no extra cost." : left <= 0 ? "All " + t.s.photos + " included photos chosen. More can be added as extras, $10 each." : "";
        saveOrder(o);
        if (W.lightboxRefresh && $(".lightbox.open")) W.lightboxRefresh();
      };
      const openDialog = () => {
        const s = totals(o).s;
        $("#d-title").textContent = "Your " + s.name + " includes " + s.photos + " photos";
        dialogOpener = document.activeElement;
        dialog.classList.add("open");
        $("#d-extra").focus();
      };
      const closeDialog = () => { pending = null; dialog.classList.remove("open"); if (dialogOpener && dialogOpener.focus) dialogOpener.focus(); };
      dialog.addEventListener("keydown", e => keepFocusIn(dialog, e));
      dialog.addEventListener("click", e => { if (e.target === dialog) closeDialog(); });
      document.addEventListener("keydown", e => { if (e.key === "Escape" && dialog.classList.contains("open")) { e.stopImmediatePropagation(); closeDialog(); } }, true);
      $("#d-extra").onclick = () => { o.extrasOk = true; if (pending) o.selected.push(pending); render(); closeDialog(); };
      $("#d-cancel").onclick = closeDialog;

      const toggle = n => {
        if (o.selected.includes(n)) { o.selected = o.selected.filter(x => x !== n); render(); return; }
        if (o.selected.length >= totals(o).s.photos && !o.extrasOk) { pending = n; openDialog(); return; }
        o.selected.push(n);
        render();
      };
      const choose = { isOn: n => o.selected.includes(n), toggle };
      $$("#g-grid .photo").forEach(el => {
        const n = +el.dataset.n;
        $(".select-btn", el).addEventListener("click", () => toggle(n));
        $(".photo-open", el).addEventListener("click", e => lightbox(S.photos, +e.currentTarget.dataset.i, true, choose));
      });
      $$(".pay-btn").forEach(b => b.addEventListener("click", e => { if (o.selected.length === 0) { e.preventDefault(); return; } saveOrder(o); }));
      render();
      if (demo === "limit") { pending = S.photos[5]; openDialog(); }
    },

    payment() {
      const forDeposit = params.get("for") !== "balance";
      const o = loadOrder();
      const t = totals(o.selected.length ? o : { ...o, selected: W.session.photos.slice(0, 5) });
      $("#pay-what").textContent = forDeposit ? "Session deposit: " + serviceById(W.booking.service).name + ", " + W.booking.date : "Your photos: " + t.s.name + (t.extras ? " + " + t.extras + " extra" : "") + (t.discount ? " (referral discount applied)" : "");
      $("#pay-amount").textContent = money(forDeposit ? W.deposit : t.balance);
      $("#pay-ok").href = forDeposit ? "booking-confirmed.html" : "download.html";
      $("#pay-back").href = forDeposit ? "booking-approved.html" : "gallery.html";
    },

    download() {
      const o = loadOrder();
      const photos = o.selected.length ? o.selected : W.session.photos.slice(0, 5);
      $("#d-count").textContent = photos.length + " photos";
      $$(".closes").forEach(el => (el.textContent = W.session.closes));
      $("#d-list").innerHTML = photos.map((n, i) => `
        <div class="download-item"><img src="${W.photo(n)}" alt="Your photo ${i + 1}: ${esc(W.alt(n))}" loading="lazy">
          <div><span>Photo ${i + 1}</span><a class="btn btn-ghost btn-small" href="${W.photo(n)}" download aria-label="Download photo ${i + 1}">Download</a></div></div>`).join("");
      $("#zip").addEventListener("click", () => toast("In the real site this downloads all " + photos.length + " photos as one zip file."));
    },

    review() {
      const form = $("#review-form");
      const stars = $$("input[name=rating]", form);
      const sync = () => { const v = (stars.find(s => s.checked) || {}).value; $("#rating-text").textContent = v ? v + " out of 5" : "No rating chosen yet"; };
      form.addEventListener("change", sync);
      sync();
      const validate = formErrors(form, () => [
        { f: "shownName", msg: "Enter the name to show with your review.", ok: () => val(form, "shownName") },
        { f: "rating", msg: "Choose a rating from 1 to 5 stars.", ok: () => stars.some(s => s.checked) },
        { f: "text", msg: "Write a few words about your session.", ok: () => val(form, "text").length >= 10 },
        { f: "gift", msg: "Tell us whether you received a discount or gift.", ok: () => !!form.querySelector("input[name=gift]:checked") },
        { f: "connected", msg: "Tell us whether you are connected to the business.", ok: () => !!form.querySelector("input[name=connected]:checked") },
        { f: "adult", msg: "Confirm that you are 18 or older.", ok: () => form.elements.adult.checked }
      ]);
      const done = () => { $("#review-wrap").hidden = true; $("#review-sent").hidden = false; $("#review-sent").focus(); };
      form.addEventListener("submit", e => { e.preventDefault(); if (validate()) done(); });
      if (params.get("demo") === "sent") done();
    },

    policy() {
      const P = window.WCS_POLICIES;
      const id = POLICIES.some(([k]) => k === params.get("p")) ? params.get("p") : "booking";
      const doc = P.sections[id];
      document.title = doc.title + " · Wild Canine Studios";
      $("#pol-nav").innerHTML = POLICIES.map(([k, name]) => `<a href="policy.html?p=${k}"${k === id ? ' aria-current="page"' : ""}>${name}</a>`).join("");
      const navEl = $("#pol-nav"), cur = $("[aria-current]", navEl);
      if (navEl.scrollWidth > navEl.clientWidth) navEl.scrollLeft = cur.offsetLeft - navEl.offsetLeft;
      $("#pol-title").textContent = doc.title;
      $("#pol-version").textContent = "Version " + P.version + " · " + P.date;
      const blanks = ["full name", "date", "partner or shelter name", "child's first name(s)"];
      $("#pol-body").innerHTML = doc.html.replace(/\[([^\]]+)\]/g, (m, t) => blanks.includes(t) ? `<span class="fill" title="Filled in when signing">${t}</span>` : placeholder(t));
    },

    brand() {
      $$("[data-wm-demo]").forEach(el => el.insertAdjacentHTML("beforeend", watermark()));
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    frame();
    const p = document.body.dataset.page;
    if (p && pages[p]) pages[p]();
  });
})();
