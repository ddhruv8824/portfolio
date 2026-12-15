// Order flow: size, colour, message, delivery PIN -> a WhatsApp message with the order typed in.
// No backend: WhatsApp is the lead inbox. Choices are kept in localStorage so a returning visitor
// finds their order still filled in.
(function () {
  var WA_NUMBER = "919664001741";
  var STORE_KEY = "pna-order";

  // Fire an analytics event if GA4 / GTM is ever added; does nothing otherwise.
  function track(name, params) {
    if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    else if (Array.isArray(window.dataLayer)) window.dataLayer.push(Object.assign({ event: name }, params || {}));
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-track]");
    if (a && a.tagName === "A") track("whatsapp_click", { placement: a.dataset.track });
  });

  var form = document.getElementById("order-form");
  if (!form) return;

  var msg = document.getElementById("o-message");
  var pin = document.getElementById("o-pin");
  var date = document.getElementById("o-date");
  var count = document.getElementById("o-count");
  var pinNote = document.getElementById("o-pin-note");
  var msgErr = document.getElementById("o-message-error");
  var pinErr = document.getElementById("o-pin-error");
  var out = {
    size: document.getElementById("os-size"),
    colour: document.getElementById("os-colour"),
    message: document.getElementById("os-message"),
    pin: document.getElementById("os-pin")
  };

  // Don't allow a date in the past
  var today = new Date();
  date.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  function checked(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }
  function setChecked(name, value) {
    var el = form.querySelector('input[name="' + name + '"][value="' + (value || "").replace(/"/g, "") + '"]');
    if (el) el.checked = true;
  }
  // "Medium (about 24 in / 2 ft wide)" -> "Medium (~2 ft wide)"
  function shortSize(v) { return v.replace(/\(about [^/]*\/ ([^)]*)\)/, "(~$1)"); }

  // Udaipur city PINs are 31300x; the rest of 313xxx is the Udaipur region.
  function pinInfo(p) {
    if (!/^[1-9]\d{5}$/.test(p)) return null;
    if (/^31300\d$/.test(p)) return { zone: "udaipur", text: "Udaipur city: we deliver to your door or venue. Urgent orders in 24 hours." };
    if (/^313\d{3}$/.test(p)) return { zone: "near", text: "Near Udaipur: we can deliver. We'll confirm the timing on WhatsApp." };
    return { zone: "india", text: "Outside Udaipur: we'll confirm shipping and timing on WhatsApp." };
  }

  function data() {
    return {
      size: checked("size"),
      unsure: form.elements.unsure.checked,
      colour: checked("colour"),
      message: msg.value.replace(/\s+/g, " ").trim(),
      pin: pin.value.trim(),
      date: date.value
    };
  }

  function render() {
    var d = data();
    out.size.textContent = d.unsure ? "Help me choose" : shortSize(d.size);
    out.colour.textContent = d.colour;
    out.message.textContent = d.message || "Not added yet";
    out.message.classList.toggle("is-empty", !d.message);
    var info = pinInfo(d.pin);
    out.pin.textContent = info ? d.pin + (info.zone === "udaipur" ? " · Udaipur" : "") : "Not added yet";
    out.pin.classList.toggle("is-empty", !info);
    count.textContent = msg.value.length + "/" + msg.maxLength;
    pinNote.textContent = info ? info.text : "Udaipur PIN codes get delivery to your door or venue.";
    pinNote.dataset.zone = info ? info.zone : "";
    try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch (e) {}
  }

  function prettyDate(iso) {
    var p = iso.split("-");
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return Number(p[2]) + " " + months[Number(p[1]) - 1] + " " + p[0];
  }

  function waLink(d) {
    var lines = [
      "Hi Prince Neon Art! I'd like a price for this sign:",
      "",
      "Message: " + d.message,
      "Size: " + (d.unsure ? "Not sure, please suggest" : d.size),
      "Colour: " + d.colour,
      "Delivery PIN: " + d.pin
    ];
    if (d.date) lines.push("Needed by: " + prettyDate(d.date));
    lines.push("", "(Sent from your website order form)");
    return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(lines.join("\n"));
  }

  function showError(input, errEl, show) {
    errEl.hidden = !show;
    input.setAttribute("aria-invalid", show ? "true" : "false");
  }

  // Digits only in the PIN box
  pin.addEventListener("input", function () {
    var clean = pin.value.replace(/\D/g, "").slice(0, 6);
    if (clean !== pin.value) pin.value = clean;
    if (pinInfo(clean)) showError(pin, pinErr, false);
  });
  msg.addEventListener("input", function () { if (msg.value.trim()) showError(msg, msgErr, false); });
  // Enter in the message box submits instead of adding a new line
  msg.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit")); }
  });
  form.addEventListener("input", render);
  form.addEventListener("change", render);

  var started = false;
  form.addEventListener("focusin", function () {
    if (!started) { started = true; track("order_form_start"); }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var d = data();
    var msgOk = !!d.message;
    var pinOk = !!pinInfo(d.pin);
    showError(msg, msgErr, !msgOk);
    showError(pin, pinErr, !pinOk);
    if (!msgOk) { msg.focus(); return; }
    if (!pinOk) { pin.focus(); return; }
    track("generate_lead", { method: "whatsapp_order", size: d.size, colour: d.colour, zone: pinInfo(d.pin).zone });
    window.open(waLink(d), "_blank", "noopener");
  });

  // Restore a half-filled order
  try {
    var saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (saved) {
      setChecked("size", saved.size);
      setChecked("colour", saved.colour);
      form.elements.unsure.checked = !!saved.unsure;
      msg.value = saved.message || "";
      pin.value = saved.pin || "";
      if (saved.date && saved.date >= date.min) date.value = saved.date;
    }
  } catch (e) {}

  // "Order this design" in the name preview carries the text and colour into this form
  var fromDesigner = document.getElementById("neon-order");
  if (fromDesigner) {
    fromDesigner.addEventListener("click", function () {
      var text = document.getElementById("neon-input").value.trim();
      var sign = document.getElementById("neon-text");
      if (text) msg.value = sign ? sign.textContent.slice(0, msg.maxLength) : text.slice(0, msg.maxLength);
      var on = document.querySelector("#neon-colours .swatch.is-on");
      if (on) setChecked("colour", on.dataset.name);
      render();
      track("designer_to_order");
      setTimeout(function () { (msg.value ? pin : msg).focus({ preventScroll: true }); }, 500);
    });
  }

  // Hide the floating WhatsApp button while the order's own send button is on screen, so there is one clear action
  var float = document.getElementById("wa-float");
  var summary = form.querySelector(".order-summary");
  if (float && summary && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      float.classList.toggle("is-hidden", entries[0].isIntersecting);
    }).observe(summary);
  }

  // Play clips in the "Switched on" strip only while they are visible
  var clips = document.querySelectorAll(".lit-card video");
  if (clips.length && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) en.target.play().catch(function () {}); else en.target.pause(); });
    }, { threshold: 0.5 });
    clips.forEach(function (v) { vio.observe(v); });
  }

  render();
})();
