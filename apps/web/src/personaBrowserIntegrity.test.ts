import {afterEach,expect,it,vi} from 'vitest';
import {personaSha256,personaRandomUUID} from './personaBrowserIntegrity';
afterEach(()=>vi.unstubAllGlobals());
it('LAN UUID retains random bytes and RFC4122 version/variant without Math.random',()=>{vi.stubGlobal('crypto',{getRandomValues:(b:Uint8Array)=>{b.fill(255);return b}});expect(personaRandomUUID()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')});
it('LAN hashing uses only authenticated local Worker and checks byte count',async()=>{
 vi.stubGlobal('crypto',{});const sha='a'.repeat(64);
 const fetch=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({service:'persona-media-worker',token:'local'})}).mockResolvedValueOnce({ok:true,json:async()=>({sha256:sha,bytes:3})});vi.stubGlobal('fetch',fetch);
 expect(await personaSha256(new Uint8Array([1,2,3]))).toBe(sha);
 expect(fetch.mock.calls[1][0]).toMatch(/\/integrity\/sha256$/);expect(fetch.mock.calls[1][1].headers['X-Persona-Worker-Token']).toBe('local');
 fetch.mockResolvedValueOnce({ok:true,json:async()=>({service:'persona-media-worker',token:'local'})}).mockResolvedValueOnce({ok:true,json:async()=>({sha256:sha,bytes:4})});await expect(personaSha256(new Uint8Array(3))).rejects.toThrow();
});
it('WebCrypto path preserves exact digest without network',async()=>{
 const digest=vi.fn().mockResolvedValue(new Uint8Array([0,15,255]).buffer);vi.stubGlobal('crypto',{subtle:{digest}});const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 expect(await personaSha256(new Uint8Array([7]))).toBe('000fff');expect(fetch).not.toHaveBeenCalled();expect(digest.mock.calls[0][0]).toBe('SHA-256');
});
