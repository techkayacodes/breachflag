import assert from "node:assert/strict";
import { test } from "node:test";
import { isPrivateAddress, normaliseSiteUrl } from "../src/lib/url-safety";

test("private and metadata addresses are blocked", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "::ffff:10.0.0.1"]) {
    assert.ok(isPrivateAddress(ip), ip);
  }
  for (const ip of ["8.8.8.8", "76.76.21.21", "2606:4700::1111"]) assert.ok(!isPrivateAddress(ip), ip);
});

test("site addresses are cleaned up and odd ones refused", () => {
  assert.equal(normaliseSiteUrl("myapp.lovable.app/pricing?x=1")?.href, "https://myapp.lovable.app/");
  assert.equal(normaliseSiteUrl("http://example.com")?.href, "http://example.com/");
  for (const bad of ["", "localhost", "http://10.0.0.1", "ftp://x.com", "https://user:pw@x.com", "intranet.local", "javascript:alert(1)"]) {
    assert.equal(normaliseSiteUrl(bad), null, bad);
  }
});
