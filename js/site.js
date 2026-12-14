/* Two small things: the light/dark switch, and e-mail addresses that stay scrambled until asked for. */
(function () {
    'use strict';
    var root = document.documentElement;
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* The stored choice is applied before first paint by the inline script in <head>. */
    var toggle = document.getElementById('theme-toggle');
    function isDark() { return root.getAttribute('data-theme') === 'dark'; }
    if (toggle) {
        toggle.hidden = false;
        toggle.textContent = isDark() ? 'Light mode' : 'Dark mode';
        toggle.addEventListener('click', function () {
            var dark = !isDark();
            if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
            try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) { /* private mode: the choice lasts for this visit */ }
            toggle.textContent = dark ? 'Light mode' : 'Dark mode';
        });
    }

    /* Each address is kept in two halves in the markup, shown with its letters shuffled, and sorted
       into place one letter at a time when the reader asks. */
    function shuffled(chars) {
        var a = chars.slice(), i, j, t;
        do {
            for (i = a.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
        } while (a.join('') === chars.join(''));
        return a;
    }
    function link(el, address) {
        var a = document.createElement('a');
        a.href = 'mailto:' + address; a.textContent = address;
        el.textContent = ''; el.appendChild(a);
    }
    function settle(el, address, letters) {
        var target = address.split(''), done = 0;
        (function step() {
            if (done >= target.length) { link(el, address); return; }
            var at = letters.indexOf(target[done], done), t = letters[done];
            letters[done] = letters[at]; letters[at] = t;
            done++;
            el.textContent = letters.join('');
            setTimeout(step, 55);
        })();
    }

    var button = document.getElementById('unscramble');
    var items = Array.prototype.map.call(document.querySelectorAll('.email[data-user]'), function (el) {
        var address = el.getAttribute('data-user') + '@' + el.getAttribute('data-host'), letters = shuffled(address.split(''));
        el.textContent = letters.join('');
        return { el: el, address: address, letters: letters };
    });
    if (button && items.length) {
        button.hidden = false;
        button.addEventListener('click', function () {
            button.hidden = true;
            items.forEach(function (it) { if (reduced) link(it.el, it.address); else settle(it.el, it.address, it.letters); });
        });
    }
})();
