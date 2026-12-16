// Standalone renderer. Implements our local adapter interface with a single FFmpeg filter graph.
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
module.exports = (videoTool, infoTool, signal) => {
  async function exec(exe, args, timeout = 540000) {
    const { stdout } = await promisify(execFile)(exe, args, {
      signal,
      timeout,
      windowsHide: true,
      maxBuffer: 1048576,
    });
    return stdout;
  }
  async function probe(input) {
    const { streams, format } = JSON.parse(
      await exec(infoTool, [
        '-loglevel',
        'error',
        '-show_entries',
        'format=duration:stream=codec_type,width,height,avg_frame_rate',
        '-of',
        'json',
        input,
      ]),
    );
    const video = streams.find((s) => s.codec_type === 'video');
    if (!video || !(Number(format.duration) > 0)) throw Error('Thiếu hình ảnh hoặc thời lượng.');
    const rate = video.avg_frame_rate.split('/').map((n) => Number(n));
    return {
      w: video.width,
      h: video.height,
      seconds: Number(format.duration),
      hasAudio: streams.some((s) => s.codec_type === 'audio'),
      fps: rate[0] / rate[1],
    };
  }
  async function lastFrame(input, dest) {
    await exec(videoTool, [
      '-loglevel',
      'error',
      '-y',
      '-sseof',
      '-0.8',
      '-i',
      input,
      '-vf',
      'reverse,scale=960:960:force_original_aspect_ratio=decrease',
      '-frames:v',
      '1',
      '-q:v',
      '2',
      dest,
    ]);
  }
  function partRule(index, total) {
    return (
      'Scene ' +
      (index + 1) +
      ' of ' +
      total +
      '. ' +
      (index
        ? 'Continue from the supplied opening frame, maintaining subject, voice, setting and momentum. No recap. '
        : 'Open with a clear visual hook. ') +
      (index === total - 1 ? 'Resolve the story.' : 'Continue naturally into the following scene.')
    );
  }
  async function assemble(folder, clips, total, ratio, result) {
    const [a, b] = ratio.split(':').map(Number);
    const w = Math.round((1080 * a) / Math.min(a, b)),
      h = Math.round((1080 * b) / Math.min(a, b));
    const args = ['-loglevel', 'error', '-y'],
      filters = [],
      seg = total / clips.length;
    const refs = clips.map((clip, i) => {
      args.push('-i', path.join(folder, clip.file));
      filters.push(
        '[' +
          i +
          ':v]scale=' +
          w +
          ':' +
          h +
          ':force_original_aspect_ratio=increase,crop=' +
          w +
          ':' +
          h +
          ',setsar=1,fps=30,tpad=stop_mode=clone:stop_duration=' +
          seg +
          ',trim=duration=' +
          seg +
          ',setpts=PTS-STARTPTS[v' +
          i +
          ']',
      );
      const src = clip.hasAudio
        ? '[' + i + ':a]aresample=48000,aformat=channel_layouts=stereo,apad'
        : 'anullsrc=r=48000:cl=stereo';
      filters.push(
        src +
          ',atrim=duration=' +
          seg +
          ',asetpts=PTS-STARTPTS,afade=d=0.045,afade=t=out:st=' +
          (seg - 0.045) +
          ':d=0.045[a' +
          i +
          ']',
      );
      return '[v' + i + '][a' + i + ']';
    });
    filters.push(refs.join('') + 'concat=n=' + clips.length + ':v=1:a=1[picture][sound]');
    args.push(
      '-filter_complex_threads',
      '2',
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[picture]',
      '-map',
      '[sound]',
      '-c:v',
      'libx264',
      '-threads',
      '4',
      '-crf',
      '18',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      result,
    );
    await exec(videoTool, args);
  }
  return { exec, probe, lastFrame, partRule, assemble };
};
