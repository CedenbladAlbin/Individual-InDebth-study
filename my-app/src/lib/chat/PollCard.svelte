<script lang="ts">
  import { now } from '$lib/nextSessions';
  import { sessionLabel } from '$lib/countdown';
  import { ANSWERS, bestDates, type Answer, type Poll } from './shared';

  export let poll: Poll;
  export let isDm = false;
  export let onVote: (option: string, answer: Answer | null) => Promise<void>;
  export let onPick: (option: string) => Promise<void>;

  const LABEL: Record<Answer, string> = { yes: 'Yes', maybe: 'If needed', no: 'No' };
  let busy = false;
  async function run(action: Promise<void>) {
    busy = true;
    await action;
    busy = false;
  }

  $: best = bestDates(poll);
</script>

<ul>
  {#each poll.options as o (o.id)}
    {@const past = new Date(o.at).getTime() <= $now}
    <li class:chosen={poll.chosen === o.id} class:faded={poll.chosen && poll.chosen !== o.id}>
      <div class="head">
        <strong>{sessionLabel(o.at)}</strong>
        {#if poll.chosen === o.id}<span class="badge badge-primary">Chosen</span>
        {:else if !poll.chosen && best.includes(o.id)}<span class="badge">Best so far</span>{/if}
        {#if isDm && poll.chosen !== o.id && !past}
          <button class="pick" disabled={busy} on:click={() => run(onPick(o.id))}>Pick this date</button>
        {/if}
      </div>
      {#if !poll.chosen}
        <div class="answers" role="group" aria-label={`Can you play ${sessionLabel(o.at)}?`}>
          {#each ANSWERS as a}
            <button class="answer {a}" aria-pressed={o.mine === a} disabled={busy || past} on:click={() => run(onVote(o.id, o.mine === a ? null : a))}>{LABEL[a]}</button>
          {/each}
        </div>
      {/if}
      {#each ANSWERS as a}
        {#if o[a].length}<p class="names"><span class="count {a}">{LABEL[a]} {o[a].length}</span> {o[a].join(', ')}</p>{/if}
      {/each}
    </li>
  {/each}
</ul>
{#if !poll.chosen && poll.waiting.length}<p class="names waiting">Not answered: {poll.waiting.join(', ')}</p>{/if}

<style>
  ul { display: flex; flex-direction: column; gap: var(--sp-2); margin: var(--sp-2) 0 0; padding: 0; list-style: none; }
  li { padding: var(--sp-3); background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-md); }
  li.chosen { border-color: var(--primary-text); }
  li.faded { opacity: 0.62; }
  .head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2) var(--sp-3); }
  .pick { margin-left: auto; padding: 0; border: none; background: none; color: var(--primary-text); font-size: var(--fs-xs); font-weight: 600; cursor: pointer; }
  .pick:hover { text-decoration: underline; }
  .answers { display: flex; gap: var(--sp-2); margin: var(--sp-2) 0; }
  .answer {
    flex: 1;
    min-height: var(--control-h);
    padding: 0 var(--sp-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    background: none;
    font-size: var(--fs-xs);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }
  .answer:hover:not(:disabled) { background: var(--surface-3); }
  .yes { --c: var(--success); }
  .maybe { --c: var(--warning); }
  .no { --c: var(--danger); }
  .answer[aria-pressed='true'] { border-color: var(--c); background: color-mix(in srgb, var(--c) 24%, transparent); }
  .names { font-size: var(--fs-xs); color: var(--text-muted); overflow-wrap: anywhere; }
  .count { color: var(--text); font-weight: 600; }
  .count::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 5px; border-radius: 50%; background: var(--c); }
  .waiting { margin-top: var(--sp-2); }
</style>
