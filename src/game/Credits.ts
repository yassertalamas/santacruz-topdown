interface CreditImage { building: string; title: string; author: string; license: string; licenseUrl: string; url: string; changes: string }

/** Pantalla de créditos (tecla C): OpenStreetMap y, si hubiera, fotos de Wikimedia Commons usadas en el juego (hoy ninguna). */
export class Credits {
  private el = document.createElement('div');

  constructor() {
    this.el.id = 'credits';
    this.el.className = 'hidden';
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.el.classList.add('hidden'); }); // en el celular no hay Esc
    document.body.appendChild(this.el);
    fetch(`${import.meta.env.BASE_URL}assets/credits.json`)
      .then((r) => r.json())
      .then((d: { images: CreditImage[] }) => this.render(d.images))
      .catch(() => this.render([]));
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyC') this.el.classList.toggle('hidden');
      else if (e.code === 'Escape') this.el.classList.add('hidden');
    });
  }

  private render(images: CreditImage[]): void {
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    const rows = images
      .map((i) => `<li><b>${esc(i.building)}</b><br><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a> — ${esc(i.author)} — <a href="${esc(i.licenseUrl)}" target="_blank" rel="noopener">${esc(i.license)}</a><br><small>Cambios: ${esc(i.changes)}</small></li>`)
      .join('');
    this.el.innerHTML = `<div class="panel"><h2>Créditos</h2><p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL)</p>${rows ? `<h3>Fotos (Wikimedia Commons)</h3><ul>${rows}</ul>` : ''}<p><small>El resto de edificios, árboles y monumentos son modelos procedurales. Pulsa C o Esc para cerrar.</small></p></div>`;
  }
}
