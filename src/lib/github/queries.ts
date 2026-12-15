/** GraphQL documents, kept apart from the code that pages through them. */

const CALENDAR = `contributionCalendar { weeks { contributionDays { date contributionCount } } }`;
const TOTALS = `totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions restrictedContributionsCount`;

/** The signed-in person. Works with read:user alone, which is all a personal sign-in grants. */
export const VIEWER = /* GraphQL */ `
  query Viewer {
    viewer {
      login
      name
      avatarUrl
    }
  }
`;

/** Their organizations. Needs read:org: GitHub refuses it outright for a personal sign-in. */
export const VIEWER_ORGANIZATIONS = /* GraphQL */ `
  query ViewerOrganizations {
    viewer {
      organizations(first: 100) {
        nodes {
          login
          name
          avatarUrl
          viewerCanAdminister
        }
      }
    }
  }
`;

export const ORGANIZATION = /* GraphQL */ `
  query Organization($org: String!, $after: String) {
    organization(login: $org) {
      id
      login
      name
      avatarUrl
      viewerCanAdminister
      viewerIsAMember
      membersWithRole(first: 100, after: $after) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          login
          name
          avatarUrl
          email
        }
      }
    }
  }
`;

/**
 * One query covers several teammates at once: their contribution totals and
 * calendar for the org, plus search counts: pull requests merged, other
 * people's pull requests reviewed, and unmerged work (open now, or closed
 * without merging). Logins arrive as variables.
 */
export function teamBatch(size: number): string {
  const vars = Array.from(
    { length: size },
    (_, i) => `$l${i}: String!, $m${i}: String!, $r${i}: String!, $o${i}: String!, $a${i}: String!`,
  ).join(", ");
  const fields = Array.from(
    { length: size },
    (_, i) => `
      u${i}: user(login: $l${i}) {
        login name avatarUrl
        contributionsCollection(organizationID: $orgId, from: $from, to: $to) { ${TOTALS} ${CALENDAR} }
      }
      m${i}: search(query: $m${i}, type: ISSUE, first: 0) { issueCount }
      r${i}: search(query: $r${i}, type: ISSUE, first: 0) { issueCount }
      o${i}: search(query: $o${i}, type: ISSUE, first: 0) { issueCount }
      a${i}: search(query: $a${i}, type: ISSUE, first: 0) { issueCount }`,
  ).join("\n");
  return `query TeamBatch($orgId: ID!, $from: DateTime!, $to: DateTime!, ${vars}) { ${fields} }`;
}

export const USER_SUMMARY = /* GraphQL */ `
  query UserSummary($login: String!, $orgId: ID, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      id
      login
      name
      avatarUrl
      contributionsCollection(organizationID: $orgId, from: $from, to: $to) {
        ${TOTALS}
        ${CALENDAR}
        commitContributionsByRepository(maxRepositories: 25) {
          repository { name owner { login } nameWithOwner url isPrivate primaryLanguage { name color } }
          contributions { totalCount }
        }
      }
    }
  }
`;

const OWN_PUBLIC_REPOS = `ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: STARGAZERS, direction: DESC }`;

/** Stars, followers and GitHub program flags. Sums stars over the 100 most-starred repos, which is all of them for almost everyone. */
export const USER_RECOGNITION = /* GraphQL */ `
  query UserRecognition($login: String!) {
    user(login: $login) {
      followers { totalCount }
      sponsors { totalCount }
      isGitHubStar
      isCampusExpert
      isBountyHunter
      isDeveloperProgramMember
      hasSponsorsListing
      repositories(first: 100, ${OWN_PUBLIC_REPOS}) {
        nodes { nameWithOwner url stargazerCount }
      }
    }
  }
`;

/** Recent star dates on the most-starred repos. Some tokens may not read these: callers treat null nodes as unknown. */
export const USER_RECENT_STARS = /* GraphQL */ `
  query UserRecentStars($login: String!) {
    user(login: $login) {
      repositories(first: 5, ${OWN_PUBLIC_REPOS}) {
        nodes {
          stargazers(first: 100, orderBy: { field: STARRED_AT, direction: DESC }) { edges { starredAt } }
        }
      }
    }
  }
`;

export const USER_REVIEWS = /* GraphQL */ `
  query UserReviews($login: String!, $orgId: ID, $from: DateTime!, $to: DateTime!, $after: String) {
    user(login: $login) {
      contributionsCollection(organizationID: $orgId, from: $from, to: $to) {
        pullRequestReviewContributions(first: 100, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            pullRequestReview {
              state
              submittedAt
            }
            pullRequest {
              author {
                login
              }
              repository {
                nameWithOwner
              }
            }
          }
        }
      }
    }
  }
`;

export const REPO_BRANCHES = /* GraphQL */ `
  query RepoBranches($owner: String!, $name: String!) {
    repository(owner: $owner, name: $name) {
      defaultBranchRef {
        name
      }
      refs(refPrefix: "refs/heads/", first: 100, orderBy: { field: TAG_COMMIT_DATE, direction: DESC }) {
        nodes {
          name
          target {
            ... on Commit {
              committedDate
              author {
                user {
                  login
                }
              }
            }
          }
          merged: associatedPullRequests(states: [MERGED]) {
            totalCount
          }
          open: associatedPullRequests(states: [OPEN]) {
            totalCount
          }
        }
      }
    }
  }
`;

/**
 * How many of this author's commits in the year each branch contains, plus,
 * for each candidate branch `$b{i}`, how far it is ahead of the base branch
 * (commits the base never received).
 */
export function repoBranchCounts(candidates: number): string {
  const vars = Array.from({ length: candidates }, (_, i) => `, $b${i}: String!`).join("");
  const compares = Array.from({ length: candidates }, (_, i) => `c${i}: compare(headRef: $b${i}) { aheadBy status }`).join(" ");
  return `query RepoBranchCounts($owner: String!, $name: String!, $author: ID!, $since: GitTimestamp!, $until: GitTimestamp!, $production: String!, $development: String!${vars}) {
    repository(owner: $owner, name: $name) {
      production: ref(qualifiedName: $production) {
        target { ... on Commit { history(author: { id: $author }, since: $since, until: $until) { totalCount } } }
      }
      development: ref(qualifiedName: $development) {
        ${compares}
        target { ... on Commit { history(author: { id: $author }, since: $since, until: $until) { totalCount } } }
      }
    }
  }`;
}

export const REPO_COMMITS = /* GraphQL */ `
  query RepoCommits(
    $owner: String!
    $name: String!
    $branch: String!
    $author: ID!
    $since: GitTimestamp!
    $until: GitTimestamp!
    $after: String
  ) {
    repository(owner: $owner, name: $name) {
      ref(qualifiedName: $branch) {
        target {
          ... on Commit {
            history(first: 100, after: $after, author: { id: $author }, since: $since, until: $until) {
              pageInfo {
                hasNextPage
                endCursor
              }
              nodes {
                oid
                authoredDate
                messageHeadline
                additions
                deletions
                url
              }
            }
          }
        }
      }
    }
  }
`;

export const PULL_REQUEST_SEARCH = /* GraphQL */ `
  query PullRequestSearch($q: String!, $after: String, $first: Int!) {
    search(query: $q, type: ISSUE, first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ... on PullRequest {
          number
          title
          url
          createdAt
          mergedAt
          closedAt
          additions
          deletions
          baseRefName
          repository {
            nameWithOwner
          }
        }
      }
    }
  }
`;

// ---------------------------------------------------------------- projects

/** The organization's repositories, most recently pushed first (forks left out). */
export const ORG_REPOSITORIES = /* GraphQL */ `
  query OrgRepositories($org: String!, $after: String) {
    organization(login: $org) {
      repositories(first: 100, after: $after, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          url
          description
          pushedAt
          isArchived
          primaryLanguage {
            name
            color
          }
        }
      }
    }
  }
`;

/** Default branch and branch names of `count` repositories, to find where work lands. */
export function repoHeads(count: number): string {
  const vars = Array.from({ length: count }, (_, i) => `$n${i}: String!`).join(", ");
  const fields = Array.from(
    { length: count },
    (_, i) => `
      r${i}: repository(owner: $owner, name: $n${i}) {
        name url
        primaryLanguage { name color }
        defaultBranchRef { name }
        refs(refPrefix: "refs/heads/", first: 100) { nodes { name } }
      }`,
  ).join("\n");
  return `query RepoHeads($owner: String!, ${vars}) { ${fields} }`;
}

/** Every commit on one branch in the year, with its author's account when the email is linked. */
export const PROJECT_HISTORY = /* GraphQL */ `
  query ProjectHistory($owner: String!, $name: String!, $branch: String!, $since: GitTimestamp!, $until: GitTimestamp!, $after: String) {
    repository(owner: $owner, name: $name) {
      ref(qualifiedName: $branch) {
        target {
          ... on Commit {
            history(first: 100, after: $after, since: $since, until: $until) {
              pageInfo {
                hasNextPage
                endCursor
              }
              nodes {
                oid
                authoredDate
                messageHeadline
                additions
                deletions
                url
                author {
                  name
                  user {
                    login
                    name
                    avatarUrl
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

/** Pull requests matching a search, with their reviews. */
export const PROJECT_PULL_REQUESTS = /* GraphQL */ `
  query ProjectPullRequests($query: String!, $after: String) {
    search(query: $query, type: ISSUE, first: 50, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ... on PullRequest {
          number
          title
          url
          repository {
            name
          }
          createdAt
          mergedAt
          closedAt
          additions
          deletions
          baseRefName
          author {
            login
            avatarUrl
            ... on User {
              name
            }
          }
          reviews(first: 30) {
            nodes {
              state
              submittedAt
              author {
                login
              }
            }
          }
        }
      }
    }
  }
`;
