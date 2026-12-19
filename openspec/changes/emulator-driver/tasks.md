## 1. Stage 1: the spike

- [ ] 1.1 `:agent` module, build type `agent` of `:app`, `AgentApplication`; `apk.mjs`: the delivered APK holds no class of `:agent`, `:harness`, `:driver`.
- [ ] 1.2 `:driver`, self-instrumenting; its provider and the attach (D3); an agent without a driver ends its process.
- [ ] 1.3 Compose's test clock in the agent (`WindowRecomposerPolicy`); one snapshot of the semantics tree.
- [ ] 1.4 One scenario (launch, an element shown) green on CI in a job of its own; the probe of step 54's task removal and of the job scheduler (D6).

## 2. Stage 2: `UiSource`

- [ ] 2.1 `UiSource` and `LocalUiSource`; `harness/ui/` reads only it. JVM and in-process runs unchanged.

## 3. Stage 3: the driver runs scenarios

- [ ] 3.1 `RemoteUiSource`, the seam of D3, S, T and idle (D5).
- [ ] 3.2 A capability without lifecycle green on the driver.

## 4. Stage 4: the lifecycle for real

- [ ] 4.1 D6 without restarts; the update build (version code 101); D9.
- [ ] 4.2 D8: the lifecycle set on the driver in its own CI job; the ghosts removed; the four known limits removed.

## 5. Stage 5: restarts

- [ ] 5.1 D7: the driver's world saved, the host's reboot and resume; steps 60 and 219 green.

## 6. Stage 6: close

- [ ] 6.1 STEPS.md 1.6 (D10), approved by the product owner in the pull request.
- [ ] 6.2 With the list empty, the known-limits gate removed (decision 4).
- [ ] 6.3 CI on the pull request passes.
