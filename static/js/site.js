/* =========================================================================
   ODONVELL DENTAL — SITE BEHAVIOUR
   Layer 5.  Progressive enhancement only: every feature degrades to a
   working, accessible experience without JavaScript.
   Phase: BUILD 01 (Foundation + Design System) — LOCKED once approved.

   Public surface (window.OD) is intentionally small so later builds can
   reuse it without re-implementing behaviour:
     OD.announce(message)             polite screen-reader announcement
     OD.initReveal(scope)
     OD.initTabs(scope)
     OD.initCompare(scope)
     OD.initDemoForms(scope)          demonstration forms (BUILD 08) — nothing
                                      is transmitted, stored or echoed
     OD.validateField(input)          -> boolean
     OD.FORM_MESSAGES                 shared bilingual form copy
   ========================================================================= */

(function () {
  'use strict';

  var root = document.documentElement;

  var prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* -----------------------------------------------------------------------
     Status region — created once, reused by every later build
     ----------------------------------------------------------------------- */
  var statusRegion = null;

  function getStatusRegion() {
    if (statusRegion && document.body.contains(statusRegion)) {
      return statusRegion;
    }
    statusRegion = document.createElement('div');
    statusRegion.className = 'od-status';
    statusRegion.setAttribute('role', 'status');
    statusRegion.setAttribute('aria-live', 'polite');
    statusRegion.setAttribute('aria-atomic', 'true');
    document.body.appendChild(statusRegion);
    return statusRegion;
  }

  function announce(message) {
    if (!message) return;
    var region = getStatusRegion();
    region.textContent = '';
    window.setTimeout(function () {
      var el = document.createElement('span');
      el.className = 'od-status__message';
      el.textContent = message;
      region.appendChild(el);
    }, 60);
    window.setTimeout(function () {
      region.textContent = '';
    }, 7000);
  }

  /* -----------------------------------------------------------------------
     Header — solidify on scroll. Passive listener, rAF-throttled.
     ----------------------------------------------------------------------- */
  function initHeader() {
    var header = document.querySelector('[data-site-header]');
    if (!header) return;

    var ticking = false;

    function update() {
      var scrolled = window.scrollY > 12;
      header.classList.toggle('is-scrolled', scrolled);
      ticking = false;
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    update();
  }

  /* -----------------------------------------------------------------------
     Mobile drawer — focus trap, Escape, scroll lock, focus restoration
     ----------------------------------------------------------------------- */
  function initDrawer() {
    var drawer = document.querySelector('[data-drawer]');
    var trigger = document.querySelector('[data-drawer-trigger]');
    if (!drawer || !trigger) return;

    var header = document.querySelector('[data-site-header]');
    var panel = drawer.querySelector('.drawer__panel');
    var lastFocused = null;

    function focusables() {
      return Array.prototype.filter.call(
        panel.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
        ),
        function (el) {
          return el.offsetParent !== null;
        }
      );
    }

    function open() {
      lastFocused = document.activeElement;
      drawer.setAttribute('data-open', 'true');
      trigger.setAttribute('aria-expanded', 'true');
      document.body.classList.add('is-locked');
      root.classList.add('is-locked');
      if (header) header.classList.add('is-drawer-open');

      var first = panel.querySelector('[data-drawer-initial-focus]') || focusables()[0];
      if (first) {
        window.setTimeout(function () {
          first.focus();
        }, 40);
      }
    }

    function close() {
      drawer.setAttribute('data-open', 'false');
      trigger.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('is-locked');
      root.classList.remove('is-locked');
      if (header) header.classList.remove('is-drawer-open');
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
    }

    function isOpen() {
      return drawer.getAttribute('data-open') === 'true';
    }

    trigger.addEventListener('click', function () {
      if (isOpen()) {
        close();
      } else {
        open();
      }
    });

    Array.prototype.forEach.call(drawer.querySelectorAll('[data-drawer-close]'), function (el) {
      el.addEventListener('click', close);
    });

    document.addEventListener('keydown', function (event) {
      if (!isOpen()) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== 'Tab') return;

      var items = focusables();
      if (!items.length) return;

      var first = items[0];
      var last = items[items.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    /* Closing when the viewport grows past the drawer breakpoint avoids a
       trapped focus context on rotation. */
    if (window.matchMedia) {
      var wide = window.matchMedia('(min-width: 68rem)');
      var onChange = function (event) {
        if (event.matches && isOpen()) close();
      };
      if (wide.addEventListener) {
        wide.addEventListener('change', onChange);
      } else if (wide.addListener) {
        wide.addListener(onChange);
      }
    }
  }

  /* -----------------------------------------------------------------------
     Scroll reveal — one IntersectionObserver for the whole document
     ----------------------------------------------------------------------- */
  var revealObserver = null;

  function initReveal(scope) {
    var nodes = (scope || document).querySelectorAll('[data-reveal]:not(.is-revealed)');
    if (!nodes.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(nodes, function (node) {
        node.classList.add('is-revealed');
      });
      return;
    }

    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          });
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.06 }
      );
    }

    Array.prototype.forEach.call(nodes, function (node) {
      revealObserver.observe(node);
    });
  }

  /* -----------------------------------------------------------------------
     Tabs — proper tablist semantics + arrow-key navigation
     ----------------------------------------------------------------------- */
  function initTabs(scope) {
    var groups = (scope || document).querySelectorAll('[data-tabs]');

    Array.prototype.forEach.call(groups, function (group) {
      if (group.dataset.tabsReady === 'true') return;
      group.dataset.tabsReady = 'true';

      var tablist = group.querySelector('[role="tablist"]');
      var tabs = Array.prototype.slice.call(group.querySelectorAll('[role="tab"]'));
      var panelContainer = group.querySelector('[data-tabs-panels]') || group;
      var panels = Array.prototype.slice.call(
        panelContainer.querySelectorAll('[role="tabpanel"]')
      );

      if (!tablist || !tabs.length || !panels.length) return;

      tablist.setAttribute('aria-orientation', 'horizontal');

      function select(tab, moveFocus) {
        tabs.forEach(function (item) {
          var active = item === tab;
          item.setAttribute('aria-selected', active ? 'true' : 'false');
          item.setAttribute('tabindex', active ? '0' : '-1');

          var panel = document.getElementById(item.getAttribute('aria-controls'));
          if (panel) {
            panel.hidden = !active;
            panel.tabIndex = 0;
          }
        });
        if (moveFocus) tab.focus();
      }

      tabs.forEach(function (tab, index) {
        tab.setAttribute('tabindex', index === 0 ? '0' : '-1');

        tab.addEventListener('click', function () {
          select(tab, false);
        });

        tab.addEventListener('keydown', function (event) {
          var rtl = getComputedStyle(tablist).direction === 'rtl';
          var step = rtl ? -1 : 1;
          var next = null;

          if (event.key === 'ArrowRight') next = tabs[(index + step + tabs.length) % tabs.length];
          else if (event.key === 'ArrowLeft') next = tabs[(index - step + tabs.length) % tabs.length];
          else if (event.key === 'Home') next = tabs[0];
          else if (event.key === 'End') next = tabs[tabs.length - 1];

          if (next) {
            event.preventDefault();
            select(next, true);
          }
        });
      });

      /* Hide everything that is not the current selection (idempotent) */
      var current = tabs.filter(function (tab) {
        return tab.getAttribute('aria-selected') === 'true';
      })[0] || tabs[0];
      select(current, false);
    });
  }

  /* -----------------------------------------------------------------------
     Before / after comparison — a real range input, labelled and keyboard
     operable, so the Results page needs no custom pointer handling.
     ----------------------------------------------------------------------- */
  function initCompare(scope) {
    var nodes = (scope || document).querySelectorAll('[data-compare]');

    Array.prototype.forEach.call(nodes, function (node) {
      var input = node.querySelector('input[type="range"]');
      if (!input) return;

      function sync() {
        node.style.setProperty('--compare-pos', input.value + '%');
      }

      input.addEventListener('input', sync);
      sync();
    });
  }

  /* -----------------------------------------------------------------------
     Accordion — single-open groups via a lightweight delegation layer
     Native <details> keeps closed panels out of the accessibility tree.
     ----------------------------------------------------------------------- */
  function initAccordions() {
    var groups = document.querySelectorAll('[data-accordion-single]');

    Array.prototype.forEach.call(groups, function (group) {
      var items = group.querySelectorAll('details.accordion__item');

      Array.prototype.forEach.call(items, function (item) {
        item.addEventListener('toggle', function () {
          if (!item.open) return;
          Array.prototype.forEach.call(items, function (other) {
            if (other !== item) other.open = false;
          });
        });
      });
    });
  }

  /* -----------------------------------------------------------------------
     Back to top
     ----------------------------------------------------------------------- */
  function initToTop() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-to-top]'), function (button) {
      button.addEventListener('click', function () {
        var behavior = prefersReducedMotion ? 'auto' : 'smooth';
        window.scrollTo({ top: 0, behavior: behavior });
        var main = document.getElementById('main');
        if (main) main.focus({ preventScroll: true });
      });
    });
  }

  /* -----------------------------------------------------------------------
     Forms — validation building blocks shared with BUILD 07.
     Copy is bilingual and read from the element's nearest [lang] ancestor,
     so no duplicate logic is needed per locale.
     ----------------------------------------------------------------------- */
  var FORM_MESSAGES = {
    en: {
      required: 'Please complete this field.',
      email: 'Please enter a valid email address.',
      phone: 'Please enter a valid phone number.',
      date: 'Please choose a valid date.',
      consent: 'Please confirm you agree before continuing.',
      pick: 'Please choose an option to continue.',
      fixed: 'Please check the highlighted fields.',
      ok: 'All fields look good.'
    },
    ar: {
      required: 'يرجى إكمال هذا الحقل.',
      email: 'يرجى إدخال بريد إلكتروني صحيح.',
      phone: 'يرجى إدخال رقم جوال صحيح.',
      date: 'يرجى اختيار تاريخ صحيح.',
      consent: 'يرجى تأكيد الموافقة قبل المتابعة.',
      pick: 'يرجى اختيار أحد الخيارات للمتابعة.',
      fixed: 'يرجى مراجعة الحقول المحددة.',
      ok: 'جميع الحقول مكتملة بشكل صحيح.'
    }
  };

  function currentLang() {
    var lang = (root.getAttribute('lang') || 'en').toLowerCase();
    return lang.indexOf('ar') === 0 ? 'ar' : 'en';
  }

  function message(key) {
    var lang = currentLang();
    return (FORM_MESSAGES[lang] && FORM_MESSAGES[lang][key]) || FORM_MESSAGES.en[key] || key;
  }

  function fieldErrorTarget(input) {
    return input.closest('.field') || input.parentElement;
  }

  /* `aria-describedby` is a space-separated list, and one control can
     legitimately reference a hint, a warning and an error at the same time.
     These two helpers read the current list, change only the single id they
     own, and leave every other reference untouched, so adding or removing an
     error never destroys the hint or warning association. */
  function describedByIds(input) {
    return String(input.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter(function (id) {
        return id !== '';
      });
  }

  function addDescribedBy(input, id) {
    if (!id) return;
    var ids = describedByIds(input);
    if (ids.indexOf(id) === -1) ids.push(id);
    input.setAttribute('aria-describedby', ids.join(' '));
  }

  function removeDescribedBy(input, id) {
    var ids = describedByIds(input).filter(function (current) {
      return current !== id;
    });

    if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
    else input.removeAttribute('aria-describedby');
  }

  function setFieldError(input, key) {
    var field = fieldErrorTarget(input);
    if (!field) return;

    var errorNode =
      field.querySelector('[data-error-for="' + input.id + '"]') || field.querySelector('.field__error');

    if (errorNode) {
      errorNode.textContent = message(key);
      errorNode.id = errorNode.id || input.id + '-error';
      /* Appended, never substituted. */
      addDescribedBy(input, errorNode.id);
    }

    field.classList.remove('is-valid');
    field.classList.add('is-invalid');
    field.setAttribute('data-invalid', 'true');
    input.setAttribute('aria-invalid', 'true');
  }

  function clearFieldError(input) {
    var field = fieldErrorTarget(input);
    if (!field) return;

    field.classList.remove('is-invalid');
    field.removeAttribute('data-invalid');
    input.removeAttribute('aria-invalid');

    /* Only the error reference is withdrawn; hints and warnings stay, and the
       attribute itself is removed only when nothing is left to describe. */
    removeDescribedBy(input, input.id + '-error');

    if (input.value.trim()) field.classList.add('is-valid');
    else field.classList.remove('is-valid');
  }

  function isEmpty(input) {
    if (input.type === 'checkbox' || input.type === 'radio') return !input.checked;
    return !String(input.value || '').trim();
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim());
  }

  /* Deliberately permissive: GCC and international formats both vary widely. */
  function isValidPhone(value) {
    var digits = String(value).replace(/[^\d]/g, '');
    return digits.length >= 8 && digits.length <= 15;
  }

  function validateField(input) {
    if (input.disabled || input.type === 'hidden') return true;

    var isRequired = input.hasAttribute('required') || input.getAttribute('aria-required') === 'true';

    /* BUILD 08 demonstration forms: a required <select> is valid only when a
       real option has been chosen. An empty value and the disabled placeholder
       option both count as unchosen, and both answer with the "pick" message
       rather than the generic "required" one. Scoped by attribute, so the
       behaviour of every other form on the site is untouched. */
    if (input.hasAttribute('data-demo-required-select')) {
      var chosen = String(input.value || '').trim();
      var placeholder =
        input.options && input.options[0] ? String(input.options[0].value || '') : '';

      if (chosen === '' || chosen === placeholder) {
        if (isRequired) {
          setFieldError(input, 'pick');
          return false;
        }
        clearFieldError(input);
        return true;
      }

      clearFieldError(input);
      return true;
    }

    if (isEmpty(input)) {
      if (isRequired) {
        setFieldError(input, 'required');
        return false;
      }
      clearFieldError(input);
      return true;
    }

    if (input.type === 'email' && !isValidEmail(input.value)) {
      setFieldError(input, 'email');
      return false;
    }

    if (input.type === 'tel' && !isValidPhone(input.value)) {
      setFieldError(input, 'phone');
      return false;
    }

    if (input.type === 'checkbox' && isRequired) {
      setFieldError(input, 'consent');
      return false;
    }

    if (input.type === 'date' && Number.isNaN(new Date(input.value).getTime())) {
      setFieldError(input, 'date');
      return false;
    }

    clearFieldError(input);
    return true;
  }

  function initForms() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-validate]'), function (input) {
      /* Validate on blur, re-validate only once the field has been touched.
         Never interrupt someone mid-typing. */
      input.addEventListener('blur', function () {
        validateField(input);
      });

      input.addEventListener('input', function () {
        var field = fieldErrorTarget(input);
        if (field && field.classList.contains('is-invalid')) validateField(input);
      });

      input.addEventListener('change', function () {
        if (input.type === 'checkbox' || input.type === 'radio' || input.tagName === 'SELECT') {
          validateField(input);
        }
      });
    });
  }

  /* -----------------------------------------------------------------------
     Demonstration forms (BUILD 08)
     The two demo forms on /book and /contact are INTERFACE DEMONSTRATIONS.
     This module is their entire behaviour. It validates in the DOM, reveals a
     localized status region, and removes what was typed. It contains no fetch,
     no XMLHttpRequest, no WebSocket, no storage, no cookie and no navigation:
     there is no request to make, no success URL to reach and nothing to keep.
     Every user-facing string is read from the form's own rendered content, so
     no localizable copy is duplicated here.
     ----------------------------------------------------------------------- */

  /* The visible label text only — the "optional" marker and the required
     asterisk are chrome and are stripped before a label is spoken. */
  function demoFieldLabel(control) {
    var field = fieldErrorTarget(control);
    if (!field) return '';

    var label = field.querySelector('.field__label') || field.querySelector('label');
    if (!label) return '';

    var clone = label.cloneNode(true);
    Array.prototype.forEach.call(
      clone.querySelectorAll('.field__optional, .field__required'),
      function (node) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
    );

    return String(clone.textContent || '').trim();
  }

  function demoErrorSummary(form) {
    var id = form.getAttribute('data-demo-error-summary');
    return id ? document.getElementById(id) : null;
  }

  function demoSuccessRegion(form) {
    var id = form.getAttribute('data-demo-success');
    return id ? document.getElementById(id) : null;
  }

  function demoErrorList(summary) {
    return summary ? summary.querySelector('[data-demo-error-list]') : null;
  }

  /* Clearing an error also restores the field's hint association, so the
     description is never left pointing at a message that has gone. The hint is
     ADDED to whatever is already described — a warning or another hint that was
     present before the error is left exactly where it was. */
  function resetDemoField(control) {
    clearFieldError(control);

    var hint = document.getElementById(control.id + '-hint');
    if (hint) addDescribedBy(control, hint.id);
  }

  function clearDemoFeedback(form) {
    var summary = demoErrorSummary(form);
    if (summary) {
      var list = demoErrorList(summary);
      if (list) list.innerHTML = '';
      summary.setAttribute('hidden', '');
    }

    var success = demoSuccessRegion(form);
    if (success) success.setAttribute('hidden', '');
  }

  /* The detail input mirrors the chosen method: `email` gets an email control,
     `phone` a telephone control, and an unchosen method falls back to a plain
     text control — which collects just as little. Both hints are localized and
     come from the form element, never from this file. */
  function syncDemoMethod(form) {
    var method = form.querySelector('[data-demo-method]');
    var detail = form.querySelector('[data-demo-detail]');
    if (!method || !detail) return;

    var hint = document.getElementById(detail.id + '-hint');
    var value = String(method.value || '');
    var nextHint;

    if (value === 'email') {
      detail.setAttribute('type', 'email');
      detail.setAttribute('inputmode', 'email');
      nextHint = form.getAttribute('data-demo-hint-email');
    } else if (value === 'phone') {
      detail.setAttribute('type', 'tel');
      detail.setAttribute('inputmode', 'tel');
      nextHint = form.getAttribute('data-demo-hint-phone');
    } else {
      detail.setAttribute('type', 'text');
      detail.removeAttribute('inputmode');
      nextHint = form.getAttribute('data-demo-hint-default');
    }

    if (hint && nextHint) hint.textContent = nextHint;
  }

  function refreshDemoCounters(form) {
    Array.prototype.forEach.call(form.querySelectorAll('[data-demo-counter]'), function (counter) {
      var field = fieldErrorTarget(counter);
      var control = field ? field.querySelector('[data-demo-maxlength]') : null;
      if (!control) return;

      var limit = Number(control.getAttribute('maxlength')) || 0;
      var used = String(control.value || '').length;

      counter.textContent = String(Math.max(0, limit - used));
    });
  }

  /* The detail control is judged against the chosen method, so phone and email
     are never both required and neither is judged by the other's rule. */
  function validateDemoControl(control) {
    if (!control.hasAttribute('data-demo-detail')) return validateField(control);

    var form = control.form;
    var method = form ? form.querySelector('[data-demo-method]') : null;
    var methodValue = method ? String(method.value || '') : '';

    if (isEmpty(control)) {
      setFieldError(control, 'required');
      return false;
    }

    if (methodValue === 'email' && !isValidEmail(control.value)) {
      setFieldError(control, 'email');
      return false;
    }

    if (methodValue === 'phone' && !isValidPhone(control.value)) {
      setFieldError(control, 'phone');
      return false;
    }

    clearFieldError(control);
    return true;
  }

  function initDemoForms(scope) {
    var host = scope || document;
    var forms = host.querySelectorAll('[data-demo-form]');

    Array.prototype.forEach.call(forms, function (form) {
      /* The submit control ships disabled in the server-rendered HTML. It is
         enabled here and only here, so a browser without scripting can never
         dispatch a submission. */
      Array.prototype.forEach.call(form.querySelectorAll('[data-demo-submit]'), function (button) {
        button.removeAttribute('disabled');
      });

      syncDemoMethod(form);
      refreshDemoCounters(form);

      var method = form.querySelector('[data-demo-method]');
      if (method) {
        method.addEventListener('change', function () {
          syncDemoMethod(form);
        });
      }

      Array.prototype.forEach.call(form.querySelectorAll('[data-demo-maxlength]'), function (control) {
        control.addEventListener('input', function () {
          refreshDemoCounters(form);
        });
      });

      /* A reset clears the demonstration's own state as well as the values. */
      form.addEventListener('reset', function () {
        window.setTimeout(function () {
          clearDemoFeedback(form);

          Array.prototype.forEach.call(form.querySelectorAll('[data-validate], [data-demo-consent]'), function (control) {
            control.classList.remove('is-invalid');
            control.removeAttribute('aria-invalid');
            var field = fieldErrorTarget(control);
            if (field) {
              field.classList.remove('is-invalid', 'is-valid', 'is-shaken');
              field.removeAttribute('data-invalid');
            }
          });

          syncDemoMethod(form);
          refreshDemoCounters(form);
        }, 0);
      });

      form.addEventListener('submit', function (event) {
        /* Nothing is transmitted. This handler is the complete response: there
           is no request, no storage and no navigation to undo. */
        event.preventDefault();

        var summary = demoErrorSummary(form);
        var success = demoSuccessRegion(form);
        var invalid = [];

        Array.prototype.forEach.call(form.querySelectorAll('[data-validate]'), function (control) {
          if (!validateDemoControl(control)) invalid.push(control);
        });

        var consent = form.querySelector('[data-demo-consent]');
        if (consent && !consent.checked) {
          setFieldError(consent, 'consent');
          invalid.push(consent);
        }

        if (invalid.length) {
          if (success) success.setAttribute('hidden', '');

          if (summary) {
            var list = demoErrorList(summary);
            if (list) {
              list.innerHTML = '';

              invalid.forEach(function (control) {
                var item = document.createElement('li');
                var link = document.createElement('a');

                link.setAttribute('href', '#' + control.id);
                link.textContent =
                  demoFieldLabel(control) || form.getAttribute('data-demo-error-fallback') || '';

                link.addEventListener('click', function (clickEvent) {
                  clickEvent.preventDefault();
                  control.focus();
                });

                item.appendChild(link);
                list.appendChild(item);
              });
            }

            summary.removeAttribute('hidden');
            summary.focus();
          } else if (invalid[0]) {
            invalid[0].focus();
          }

          return;
        }

        /* The demonstration passed. Every value is cleared and every validation
           state reset before the static confirmation appears; no value is ever
           copied into the confirmation. */
        if (summary) {
          var errorList = demoErrorList(summary);
          if (errorList) errorList.innerHTML = '';
          summary.setAttribute('hidden', '');
        }

        Array.prototype.forEach.call(form.querySelectorAll('[data-validate], [data-demo-consent]'), function (control) {
          if (control.type === 'checkbox') control.checked = false;
          else control.value = '';
          resetDemoField(control);
        });

        syncDemoMethod(form);
        refreshDemoCounters(form);

        if (success) {
          success.removeAttribute('hidden');
          success.focus();
        }
      });
    });
  }

  /* -----------------------------------------------------------------------
     Boot
     ----------------------------------------------------------------------- */
  function boot() {
    root.classList.add('js-ready');

    initHeader();
    initDrawer();
    initAccordions();
    initTabs(document);
    initCompare(document);
    initToTop();
    initForms();
    initDemoForms(document);
    initReveal(document);

    /* Local year in the footer, without shipping a date library */
    Array.prototype.forEach.call(document.querySelectorAll('[data-current-year]'), function (el) {
      el.textContent = String(new Date().getFullYear());
    });

    /* Mark the active step in a journey/steps block (used by later builds) */
    Array.prototype.forEach.call(document.querySelectorAll('[data-steps-active]'), function (list) {
      var target = list.getAttribute('data-steps-active');
      var item = list.querySelector('[data-step="' + target + '"]');
      if (item) item.classList.add('is-active');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* -----------------------------------------------------------------------
     Exported surface for later build phases
     ----------------------------------------------------------------------- */
  window.OD = {
    announce: announce,
    initReveal: initReveal,
    initTabs: initTabs,
    initCompare: initCompare,
    initDemoForms: initDemoForms,
    validateField: validateField,
    clearFieldError: clearFieldError,
    setFieldError: setFieldError,
    message: message,
    FORM_MESSAGES: FORM_MESSAGES,
    prefersReducedMotion: function () {
      return prefersReducedMotion;
    }
  };
})();
