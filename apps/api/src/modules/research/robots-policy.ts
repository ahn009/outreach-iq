import robotsParserModule from "robots-parser";

import { ResearchFetchError } from "./research.errors.js";
import type { ResearchFetcher } from "./http-fetcher.js";

export class RobotsPolicyService {
  public constructor(
    private readonly fetcher: ResearchFetcher,
    private readonly userAgent: string,
  ) {}

  public async assertAllowed(targetUrl: string): Promise<void> {
    const target = new URL(targetUrl);
    const robotsUrl = new URL("/robots.txt", target.origin).toString();
    let content: string;
    try {
      const response = await this.fetcher.fetch(robotsUrl, targetUrl);
      content = response.body.toString(
        response.characterEncoding === "latin1" ? "latin1" : "utf8",
      );
    } catch (error: unknown) {
      if (
        error instanceof ResearchFetchError &&
        error.code === "HTTP_STATUS_REJECTED" &&
        error.status === 404
      ) {
        return;
      }
      throw new ResearchFetchError(
        "ROBOTS_UNAVAILABLE",
        "robots.txt could not be verified; research was denied conservatively.",
        true,
      );
    }
    const robotsParser = robotsParserModule as unknown as (
      url: string,
      text: string,
    ) => {
      isAllowed(candidateUrl: string, userAgent?: string): boolean | undefined;
    };
    const parser = robotsParser(robotsUrl, content);
    if (parser.isAllowed(targetUrl, this.userAgent) !== true) {
      throw new ResearchFetchError(
        "ROBOTS_DISALLOWED",
        "The website robots policy disallows this research request.",
        false,
      );
    }
  }
}
