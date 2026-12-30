// The font loads without holding up the page (media="print"), and is used once it is here.
(function () {
  var font = document.querySelector('link[media="print"]');
  if (!font) return;
  var use = function () { font.media = 'all'; };
  if (font.sheet) use();
  else font.addEventListener('load', use);
})();
