import { describe, expect, it } from 'vitest';
import { b64url, fromB64url, hkdf, vapidHeader, versleutel } from '../../supabase/functions/_shared/webpush';
import { dagNaam, maakMelding, opsomming } from '../../supabase/functions/_shared/meldingteksten';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const b = (x: Uint8Array) => x as unknown as BufferSource;

/** Ontvangerkant volgens RFC 8291, zoals de browser het doet. */
async function ontsleutel(body: Uint8Array, ua: CryptoKeyPair, uaPublic: Uint8Array, authSecret: Uint8Array) {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  const asKey = await subtle.importKey('raw', b(asPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(authSecret, shared, info, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await subtle.importKey('raw', b(cek), 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: b(nonce) }, aes, b(cipher)));
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe('webpush', () => {
  it('base64url heen en terug', () => {
    const x = new Uint8Array([0, 251, 255, 62, 63, 1]);
    expect(fromB64url(b64url(x))).toEqual(x);
    expect(b64url(x)).not.toMatch(/[+/=]/);
  });

  it('versleutelt zo dat het toestel het kan lezen (aes128gcm)', async () => {
    const ua = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const uaPublic = new Uint8Array(await subtle.exportKey('raw', ua.publicKey));
    const authSecret = crypto.getRandomValues(new Uint8Array(16));
    const tekst = JSON.stringify({ title: 'Nieuw recepke', body: 'Frank hee “Lasagne” toegevoegd.' });
    const body = await versleutel(enc.encode(tekst), b64url(uaPublic), b64url(authSecret));
    expect([...body.slice(16, 20)]).toEqual([0, 0, 16, 0]);
    expect(body[20]).toBe(65);
    expect(await ontsleutel(body, ua, uaPublic, authSecret)).toBe(tekst);
  });

  it('VAPID-handtekening klopt met de publieke sleutel', async () => {
    const kp = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = await subtle.exportKey('jwk', kp.privateKey);
    const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
    const header = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', { publicKey: b64url(pub), privateKey: jwk.d!, subject: 'mailto:noreply@recepkes.nl' }, 0);
    const m = header.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/)!;
    expect(m[4]).toBe(b64url(pub));
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(m[2])));
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: 12 * 3600, sub: 'mailto:noreply@recepkes.nl' });
    const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, b(fromB64url(m[3])), b(enc.encode(`${m[1]}.${m[2]}`)));
    expect(ok).toBe(true);
  });
});

describe('meldingteksten', () => {
  it('opsomming', () => {
    expect(opsomming(['melk'], 'nl')).toBe('melk');
    expect(opsomming(['melk', 'brood'], 'nl')).toBe('melk en brood');
    expect(opsomming(['melk', 'brood', 'eieren'], 'brabants')).toBe('melk, brood en eieren');
    expect(opsomming(['a', 'b', 'c', 'd', 'e'], 'brabants')).toBe('a, b, c en nog 2 dingen');
    expect(opsomming(['a', 'b', 'c', 'd', 'e'], 'nl')).toBe('a, b, c en 2 andere');
  });

  it('dagnaam', () => {
    expect(dagNaam('2026-12-12', 'zeeuws', '2026-12-12')).toBe('vandaeg');
    expect(dagNaam('2026-12-13', 'nl', '2026-12-12')).toBe('morgen');
    expect(dagNaam('2026-12-15', 'brabants', '2026-12-12')).toBe('dinsdag');
  });

  it('in de taal van het toestel', () => {
    const items = [{ text: 'Melk' }, { text: 'Brood' }];
    expect(maakMelding('boodschappen', 'brabants', { naam: 'Frank', items })).toMatchObject({
      title: 'Boodschappenlijstje',
      body: 'Frank hee melk en brood op ’t lijstje gezet.',
      url: '#/boodschappen',
    });
    expect(maakMelding('boodschappen', 'zeeuws', { naam: 'Frank', items }).title).toBe('Commissies');
    expect(maakMelding('boodschappen', 'nl', { naam: '', items }).body).toBe('Iemand zette melk en brood op de lijst.');
  });

  it('recept, weekmenu, huisgenoot, vandaag en herinnering', () => {
    expect(maakMelding('recept', 'nl', { naam: 'Anne', items: [{ ref: 'r1', text: 'Lasagne' }] })).toMatchObject({
      body: 'Anne heeft “Lasagne” toegevoegd.',
      url: '#/recepten/r1',
    });
    expect(maakMelding('recept', 'brabants', { naam: 'Anne', items: [{ text: 'A' }, { text: 'B' }] }).body).toBe('Anne hee 2 recepkes toegevoegd: A en B.');
    expect(maakMelding('weekmenu', 'nl', { naam: 'Anne', items: [{ text: 'Soep', extra: { day: '2026-12-13' } }], vandaag: '2026-12-12' }).body)
      .toBe('Anne zette “Soep” op het weekmenu (morgen).');
    expect(maakMelding('huisgenoot', 'zeeuws', { huishouden: 'Vijverweg', items: [{ text: 'Kees' }] }).body).toBe('Kees doe nu ok mee in Vijverweg.');
    expect(maakMelding('aanvraag', 'nl', { huishouden: 'Vijverweg', items: [{ text: 'Kees' }] })).toMatchObject({
      body: 'Kees vraagt of die mee mag doen in Vijverweg. Laat diegene toe onder Meer.', url: '#/instellingen',
    });
    expect(maakMelding('aanvraag', 'brabants', { huishouden: 'Vijverweg', items: [{ text: 'Kees' }, { text: 'Eva' }] }).body)
      .toBe('2 mensen vragen of ze mee mogen doen in Vijverweg: Kees en Eva. Laat ze toe onder Meer.');
    expect(maakMelding('vandaag', 'brabants', { titels: ['Stamppot'] }).body).toBe('Vanavond eten we Stamppot. Smakelijk eten!');
    expect(maakMelding('weekmenu', 'nl', { naam: 'Anne', items: [{ text: 'Yoghurt', extra: { day: '2026-12-13', moment: 'ontbijt' } }], vandaag: '2026-12-12' }).body)
      .toBe('Anne zette “Yoghurt” op het weekmenu (morgen, ontbijt).');
    expect(maakMelding('herinnering', 'brabants', { suggestie: 'Lasagne' }).body).toContain('Misschien “Lasagne”?');
    expect(maakMelding('herinnering', 'nl', {}).url).toBe('#/chef');
    expect(maakMelding('herinnering', 'nl', { focus: 'boodschappen', suggestie: 'Lasagne' })).toMatchObject({ title: 'Staat alles erop?', url: '#/boodschappen' });
    expect(maakMelding('herinnering', 'nl', { focus: 'recepten', suggestie: 'Lasagne' }).url).toBe('#/weekmenu');
  });
});
