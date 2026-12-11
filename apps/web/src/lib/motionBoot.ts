/**
 * Pre-paint скрипт динамики: читает сохранённую конфигурацию из localStorage
 * и ставит классы на <html> ДО первой отрисовки — иначе при перезагрузке
 * полоса и анимации на миг «вспыхивают», пока React не применит настройки.
 * Вызывается из корневого layout первым элементом <body>.
 */
export const MOTION_BOOT_SCRIPT = `try{
var c=JSON.parse(localStorage.getItem('costforge-motion-cfg')||'{}');
var d=document.documentElement;
if(c.master===false)d.classList.add('fx-off');
if(c.scanline!==true)d.classList.add('fx-no-band');
if(c.glitch===false)d.classList.add('no-glitch');
if(c.pulse===false)d.classList.add('no-pulse');
if(c.nav3d===false)d.classList.add('no-nav3d');
if(c.shimmer===true)d.classList.add('fx-shimmer');
if(c.ripple===true)d.classList.add('fx-ripple-on');
}catch(e){}`;
