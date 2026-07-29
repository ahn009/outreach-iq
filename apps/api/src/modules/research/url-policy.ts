import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import ipaddr from "ipaddr.js";
import { getDomain } from "tldts";

import { ResearchFetchError } from "./research.errors.js";

export interface ResolvedTarget {
  readonly addresses: readonly ResolvedAddress[];
  readonly url: URL;
}

export interface ResolvedAddress {
  readonly address: string;
  readonly family: 4 | 6;
}

export interface HostResolver {
  resolve(hostname: string): Promise<readonly ResolvedAddress[]>;
}

export class NodeHostResolver implements HostResolver {
  public async resolve(hostname: string): Promise<readonly ResolvedAddress[]> {
    const results = await lookup(hostname, { all: true, verbatim: true });
    return results.map(({ address, family }) => ({
      address,
      family: family === 6 ? 6 : 4,
    }));
  }
}

const isPublicAddress = (address: string): boolean => {
  const parsed = ipaddr.parse(address);
  return parsed.range() === "unicast";
};

const effectivePort = (url: URL): string =>
  url.port.length > 0 ? url.port : url.protocol === "https:" ? "443" : "80";

export class ResearchUrlPolicy {
  public constructor(private readonly resolver: HostResolver) {}

  public normalize(value: string): string {
    const url = this.parse(value);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    if (
      (url.protocol === "https:" && url.port === "443") ||
      (url.protocol === "http:" && url.port === "80")
    ) {
      url.port = "";
    }
    if (url.pathname.length === 0) url.pathname = "/";
    return url.toString();
  }

  public async validate(
    value: string,
    allowedRootUrl?: string,
  ): Promise<ResolvedTarget> {
    const url = this.parse(value);
    if (
      url.toString().length > 2_048 ||
      url.hostname.length > 253 ||
      !/^[a-z0-9.-]+$/i.test(url.hostname)
    ) {
      throw new ResearchFetchError(
        "UNSAFE_URL",
        "The URL host or length is not supported.",
        false,
      );
    }
    if (allowedRootUrl !== undefined) {
      const root = this.parse(allowedRootUrl);
      const rootDomain = getDomain(root.hostname);
      const targetDomain = getDomain(url.hostname);
      if (
        rootDomain === null ||
        targetDomain === null ||
        rootDomain !== targetDomain
      ) {
        throw new ResearchFetchError(
          "CROSS_DOMAIN_REDIRECT",
          "Research navigation must remain on the company domain.",
          false,
        );
      }
    }

    const addresses =
      isIP(url.hostname) === 0
        ? await this.resolver.resolve(url.hostname)
        : [
            {
              address: url.hostname,
              family: isIP(url.hostname) === 6 ? (6 as const) : (4 as const),
            },
          ];
    if (
      addresses.length === 0 ||
      addresses.some(({ address }) => !isPublicAddress(address))
    ) {
      throw new ResearchFetchError(
        "UNSAFE_NETWORK_TARGET",
        "The URL resolves to a non-public network address.",
        false,
      );
    }
    return { addresses, url };
  }

  private parse(value: string): URL {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new ResearchFetchError("INVALID_URL", "The URL is invalid.", false);
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username.length > 0 ||
      url.password.length > 0 ||
      !["80", "443"].includes(effectivePort(url))
    ) {
      throw new ResearchFetchError(
        "UNSAFE_URL",
        "Only public HTTP and HTTPS URLs on standard ports are supported.",
        false,
      );
    }
    return url;
  }
}
