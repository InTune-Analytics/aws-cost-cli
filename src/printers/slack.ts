import fetch from 'node-fetch';
import { TotalCosts } from '../cost';

/**
 * Formats the costs by service into a string
 *
 * @param costs Cost breakdown for account
 * @returns formatted message
 */
function formatServiceBreakdown(costs: TotalCosts): string {
  // Break down by the SAME period as the headline "Total Last 7 Days" so the
  // per-service lines sum to that number. Previously this used `yesterday`,
  // which never matched the last-7-days total the reader sees above.
  const serviceCosts = costs.totalsByService.last7Days;

  const sortedServices = Object.keys(serviceCosts)
    .filter((service) => serviceCosts[service] > 0)
    .sort((a, b) => serviceCosts[b] - serviceCosts[a]);

  const lines = sortedServices.map((service) => {
    return `> ${service}: \`$${serviceCosts[service].toFixed(2)}\``;
  });

  // Closing total so the breakdown visibly sums (equals Total Last 7 Days).
  const total = sortedServices.reduce((sum, service) => sum + serviceCosts[service], 0);
  lines.push(`> *Total: \`$${total.toFixed(2)}\`*`);

  return lines.join('\n');
}

export async function notifySlack(
  accountAlias: string,
  costs: TotalCosts,
  isSummary: boolean,
  slackToken: string,
  slackChannel: string
) {
  const channel = slackChannel;

  const totals = costs.totals;

  const summary = `> *Account: ${accountAlias}*

> *Summary *
> Total Yesterday: \`$${totals.yesterday.toFixed(2)}\`
> Total Last 7 Days: \`$${totals.last7Days.toFixed(2)}\`
> Total This Month: \`$${totals.thisMonth.toFixed(2)}\`
> Total Last Month: \`$${totals.lastMonth.toFixed(2)}\`
`;

  const breakdown = `
> *Breakdown by Service (last 7 days):*
${formatServiceBreakdown(costs)}
`;

  let message = `${summary}`;
  if (!isSummary) {
    message += `${breakdown}`;
  }

  const response = await fetch('https://slack.com/api/chat.postMessage', {
    method: 'post',
    body: JSON.stringify({
      channel,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: message,
          },
        },
      ],
    }),
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Bearer ${slackToken}`,
    },
  });

  const data = (await response.json()) as { ok: boolean; error?: string };
  if (!data.ok) {
    const message = data.error || 'Unknown error';
    console.error(`\nFailed to send message to Slack: ${message}`);
    process.exit(1);
  }

  console.log('\nSuccessfully sent message to Slack');
}
