/* js/core/analytics.js · BDAY.analytics (SPEC 6.5.10): Google Analytics page view only, and only
   for a real visit over http(s) with a valid id (never file://, ?preview, ?scene or QA parameters). */
(function (BDAY) {
  'use strict';
  var started = false;
  BDAY.analytics = {
    init: function () {
      if (started) return true;
      var id = BDAY.cfg && BDAY.cfg.analyticsId, p = BDAY.params || {};
      if (!id || !/^https?:$/.test(location.protocol) || p.preview || p.scene || p.qa) return false;
      try {
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
        document.head.appendChild(s);
        window.gtag('js', new Date());
        window.gtag('config', id);
        started = true;
        return true;
      } catch (e) {
        BDAY.util.fault('core:analytics', e);
        return false;
      }
    }
  };
})(window.BDAY = window.BDAY || {});
