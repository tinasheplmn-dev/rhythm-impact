// Markeert examendata die al geweest zijn, zodat de eerstvolgende datum opvalt.
(function () {
  var vandaag = new Date(); vandaag.setHours(0, 0, 0, 0);
  document.querySelectorAll('[data-datum]').forEach(function (li) {
    if (new Date(li.getAttribute('data-datum') + 'T00:00:00') < vandaag) li.classList.add('geweest');
  });
  document.querySelectorAll('.examendata ol').forEach(function (ol) {
    var eerst = ol.querySelector('[data-datum]:not(.geweest)');
    if (eerst) eerst.classList.add('eerstvolgend');
  });
})();
