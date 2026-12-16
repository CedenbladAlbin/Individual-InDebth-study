<script lang="ts">
  import { initials, hue } from './avatar';

  export let name: string;
  /** Decides the colour behind the initials: the user id, so it survives a new name */
  export let seed: string;
  /** Key of the picture; without one the initials are shown */
  export let avatar: string | null | undefined = null;
  /** Width in pixels */
  export let size = 34;

  /** The picture that couldn't be loaded, e.g. because it was just replaced */
  let broken: string | null = null;
</script>

<!-- Hidden from screen readers: the name is always written next to it -->
<span class="avatar" style:width="{size}px" style:height="{size}px" style:font-size="{Math.round(size * 0.382)}px" style:--hue={hue(seed)} aria-hidden="true">
  {#if avatar && avatar !== broken}
    <img src={`/api/avatars/${avatar}`} alt="" width={size} height={size} on:error={() => (broken = avatar ?? null)} />
  {:else}
    {initials(name)}
  {/if}
</span>

<style>
  .avatar {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    border-radius: 50%;
    background: hsl(var(--hue) 45% 30%);
    color: #fff;
    font-weight: 700;
    line-height: 1;
    user-select: none;
  }
  img { display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
