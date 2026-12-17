0:00 Yeah, hi everyone. So, I'm going to show you the updates on the repo. As you can see, this is a real repository that I just finished, or at least I finished 16 minutes ago.
0:16 That's something that I built for this tender. There's like 286 commits, replacing commercial recruitment platform. So AI wrote most of this code, nothing reached the main branch.
0:28 Actually, this, everything is in the main branch, but, uh, yeah. It's not on production, no real users are using it, uh, yeah.
0:38 So we're gonna start by establishing what the system actually is, and what we don't know yet. So AI reads the source, uh, the documents, and then the data models, and drafts the current state picture.
0:54 A human classifies every item inside the post or pen, uh, making sure the designs are updated, and then, so it draws registers, uh, so that this register holds the open ones, and then rule 1, uh, open questions never settled inside an implementation pull request, not in the code, or not in a migration
1:18 , or seed value, or if a task can't finish without it, the task stops and says so. That rule, uh, is what stops AI speed coming, selling, uh, assumptions.
1:32 And then, uh, every task gets a one specification, it cites something like this, it cites the source requirements, it status, it states what is in scope, and what is explicitly out.
1:47 Then acceptance criteria. So acceptance criteria are written as being either given a job limit, a client limit, and a default.
1:57 The jobs limit means, and each names, the test that proves it. Every judgment the AI made is recorded as an assumption.
2:04 With each test, it's reasoning here why a threshold runs up, and that the product owner hasn't confirmed it. One file drives both the build and the verification.
2:17 Version in the git, so specification and code, move together for the value of this, and it's done. And here, there's, like, two AI tiers that I've used, or I did use for this setup.
2:35 Cloud plans and verifies the cursor, uh, running grub for this setup..6 or GPT 5.6. It writes a code, which is my executor, in which from my previous videos, I've explained it.
2:46 So the input to the coding model is the prompt, one step. The files it may touch, and the files it must not.
2:58 So there are rules in the prompts and the command that proves its step. Then the output will be a diff and a structure report.
3:08 So the executor, which is the grok or GPT, can execute and read our rulebook. So every rule is inlined into every prompt.
3:17 37 skills. So there's, like, a lot of skills here. I'll show you here. Uh, so there's, like, a lot of skills here.
3:26 And then there's, like, design skills. And then, um, so 98 prompts. There's other prompts inside the folders. And then 103 logs.
3:36 And each header records the timestamp and the model version of the branch as well. So, Cool. So, these are the limits on the machine.
3:48 So, Executor can commit to push, branch, or merge, and add the dependencies. So, that's like a guardrail for the Executor, in which I decided.
3:59 So, the humans decide the architecture. The architecture, which is me, Acceptance criteria, and OpenQuestions, and every merge. So, for the test, uhm, so, I also use this test and the AI, making sure everything passed.
4:15 So, all of the test cases should pass. It should pass before, uh, commuting, making sure everything works fine and nothing breaks.
4:23 So, the chain is, should be unbroken, so Issues, Specification, Acceptance criteria, Name, Commit, and Pull request. So, yeah. So, AI gives the speed, uh, for us, so the specification, the test, and the human gates are what makes that speed safe to handle, uh, when handling, like, government agency or
4:44 , uh, enterprise. So, yeah. We are OPR. Thank you.
