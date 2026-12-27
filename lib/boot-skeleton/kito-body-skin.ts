/**
 * kitomail (r4v): the boot script puts the last design's mark on <html>
 * (data-theme-skin, lib/boot-skeleton/boot-script.ts); kitomail.css styles a
 * design through <body>. This runs as the first thing in <body> and copies
 * the mark over, so the loading screen and the first frames already look like
 * the design (Mizu's floating buttons, not Shimo's bar and purple Compose).
 * lib/theme-loader.ts sets the same mark once the theme has loaded.
 */
export const KITO_BODY_SKIN_SCRIPT =
  "try{var k=document.documentElement.getAttribute('data-theme-skin');" +
  "if(k&&document.body&&!document.body.hasAttribute('data-theme-skin'))document.body.setAttribute('data-theme-skin',k)}catch(e){}" +
  // kitomail r5v (Mizu 2.0, hooks/use-mizu-klar.ts): the insider extra's mark before the first frame.
  "try{if(localStorage.getItem('kito-mz2')==='1')document.documentElement.setAttribute('data-kito-mz2','')}catch(e){}" +
  // kitomail r8i: Back is heard by lib/kito-steps.ts before the router. Chrome calls the window's
  // listeners in the order they were added, and which file loads first is chance: this one is first.
  "window.__kitoPopFirst=1;addEventListener('popstate',function(e){if(window.__kitoPop)window.__kitoPop(e)},true);";
