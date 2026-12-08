[English]  <a href="README.md">[한국어]</a>

# ACKMANIA node pack
[Custom node for ComfyUI] Supports camera angle adjustment and Variable Tips.
<p align="center">
  <b>This is a camera angle adjustment node available in ComfyUI.</b><br>
  When generating images, it adjusts the angle, 360-degree azimuth, tilt, and distance based on the camera viewfinder.
</p>

## Quick Start

Start in an environment where ComfyUI is installed and running properly.

※ This is an early development version, so you cannot search for or install it using ComfyUI Manager.

### (1) Install via GitHub.
- git clone https://github.com/adamas202306/ACKMANIA.git
- cd ACKMANIA
- python -m pip install -r requirements.txt

### (2) Installing Manually
- Download the latest version (zip) from https://github.com/adamas202306
- Create an "ACKMANIA" folder inside "custom_nodes" and extract the zip file
- python -m pip install -r requirements.txt

---

## Workflow Map

<img width="1280" height="592" alt="workflow" src="https://github.com/user-attachments/assets/f0f2cdea-1e3f-442b-896e-c7e311140491" />

The application process is very simple.
Connect the three asset select nodes and the Camera Angle View node to the inputs of the ACKMAN Text Box, connect the output lines to the ACKMAN Translate Text Node, and then feed the output into the Clip Text Encoding node via the Positive Prompt.

## ACKMAN Camera Angle View.
### Key Features

By simulating a camera, you can set the composition, angle, and distance from the subject on set.

| Feature | Description |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Side-View**   | Sets the angle within a 180° range from the ground to the top of the subject.<br>*※ Synchronizes with the “Camera Angle” in the right-hand frame; adjusting the camera up or down triggers custom mode.* |
| **Top-View**    | Center the subject and set the camera’s direction within a 360° azimuth range.<br>※ Due to differences in how the model interprets the data, the left and right sides may occasionally be reversed when generating the image. The prompt is based on the camera’s viewpoint. |
| **Distance**    | Set the distance from the subject. Adjustable in 1-meter increments between 0.1 and 10 meters. (You can enter any desired distance in the “Distance from Subject” field in the right-hand frame without restriction.  However, the minimum unit is 10 cm.) |
| **Dutch Angle** | Adjust the camera tilt within a range of 30' to the left or right.<br>*Note: Tapping the center of the camera returns it to a horizontal position.* |
| **Subject Type** | Subject types are categorized as “People,” “Products,” and “Locations.” For “People” and “Locations,” the camera height is set based on a standard height of 190 cm.<br>"Product" is set with a camera height of 20 cm as the baseline. |
| **Camera Angle** | Adjusts the camera’s angle of view relative to the subject.<br>You can adjust the angle by dragging the camera, and the presets are as follows.<br>**Bird's-Eye View / High Angle / Slight High Angle / Eye Level / Slight Low Angle / Low Angle / Worm's-Eye View** |
| **360° Angle** | Adjusts the camera’s position within a 360° radius with the subject at the center.<br>You can adjust this by dragging the camera, and the presets are as follows:<br>**Front / Front-Right / Right / Rear-Right / Back / Rear-Left / Left / Front-Left** |
| **Focal Length** | Although referred to as focal length, this is equivalent to the lens aperture.<br>The presets are as follows.<br>**Macro / Wide-angle Snap (24mm–35mm) / Portrait Snap (50mm) / Ultra-wide-angle (20mm) / Telephoto (70mm–200mm) / Super-Telephoto (300mm–500mm)**<br>※ Based on the interpretation of the image generation prompt, ***<font color="#c0504d">if the projection space is interpreted as an indoor setting or as having objects in the vicinity, the 'Telephoto' or 'super-telephoto' modes may not be applied in some cases</font>***. |
| **Aperture** | Adjusts the amount of light entering the camera.<br>The preset options are as follows.<br>**Wide Open (f/1.2–f/2.0) / Medium Aperture (f/4–f/8) / Small Aperture (f/11–f/22)**<br>1) “Wide Open” is suitable for night photography, emotional portrait shots, and indoor photography.<br>2) “Medium Aperture” is the “Sweet Spot” and is suitable for portrait, still life, and landscape snapshots.<br>3) “Stopped-down” is suitable for large-scale landscape photography, streetlights, or creating light streaks from light sources.     |
| **User Settings** | The values set in the above feature items are displayed for each item and can be modified manually.                                                                                                                                                                                                                                  |
| **Background Blur** | Unless the prompt specifies a particular object to focus on, the camera will focus on the subject; at this point, you can choose whether to blur the background.<br>- **<font color="#c0504d">RED</font>**: Blur Off<br>- **<font color="#00b050">GREEN</font>**: Blur On |
| **Krea2** | Provides camera composition prompts in a format optimized for the Krea2 model. |
| **SD/ZTB** | Provides camera composition prompts in Stable Diffusion syntax. |

## Sample Node Application
<p align="center">
  <b>Test Prompt</b><br>
  A girl stands next to a yellow bus wearing a cone hat and holding an umbrella in her hand.
</p>
<img width="1336" height="752" alt="k_0_15" src="https://github.com/user-attachments/assets/bc0b6606-d67a-4b27-97aa-b28ce0d33f8f" />
<img width="1336" height="752" alt="k_0_14" src="https://github.com/user-attachments/assets/3a37cd71-531b-47fa-86b2-3c8f8563a1fd" />
<img width="1336" height="752" alt="k_0_13" src="https://github.com/user-attachments/assets/43679344-e4a9-4920-a7ac-adc981881ace" />
<img width="1336" height="752" alt="k_0_12" src="https://github.com/user-attachments/assets/658eadc0-abb8-4fb6-919b-3bcdf76149d7" />
<img width="1336" height="752" alt="k_0_04" src="https://github.com/user-attachments/assets/cfe73d82-9319-4b28-8a7f-7d0a7b96119e" />
<img width="1336" height="752" alt="k_0_03" src="https://github.com/user-attachments/assets/e52da2b2-5100-4b02-bd3e-4f74fd03496b" />
<img width="1336" height="752" alt="k_0_02" src="https://github.com/user-attachments/assets/25b7c5ca-2562-46f6-8971-6d14109bcf9a" />
<img width="1336" height="752" alt="k_0_01" src="https://github.com/user-attachments/assets/46305545-b953-46ec-87f0-9776e2523de3" />
<img width="1336" height="752" alt="k_0" src="https://github.com/user-attachments/assets/e8d5c6d5-55d0-4e15-9a65-fa6febbac24b" />
<img width="1336" height="752" alt="k_0_15" src="https://github.com/user-attachments/assets/5a20a909-996f-4abc-ae60-0c07008b365c" />
<img width="1336" height="752" alt="k_0_14" src="https://github.com/user-attachments/assets/d23fb69f-e082-4ee2-8875-dd5efd856a47" />
<img width="1336" height="752" alt="k_0_13" src="https://github.com/user-attachments/assets/1c2bb1cd-028f-42cf-82f9-8a7bafb5c2b7" />
<img width="848" height="1184" alt="k_0_05" src="https://github.com/user-attachments/assets/8cf9e3d1-d734-4f3d-bd5a-7ea11f4bdc52" />

### Key Updates (Rev 0.3)
- Renamed to: ACKMAN Camera Angle View
- Improved algorithms for calculating camera composition, angle, orientation, and focal length
- Added 'Focus On...' option
- Added a toggle button to enable/disable (On/Off) the node

### Key Updates (Rev 0.4)
- Fixed an error related to cache reuse in the ACKMAN Camera Angle View node
- Implemented full English UI
- Added new feature: ACKMAN Monitoring Node

## ACKMAN Asset Selector Series.
### Key Features
<img width="1899" height="819" alt="asset_series" src="https://github.com/user-attachments/assets/41d7024b-0ef5-4ef7-a275-6af195ae2fe2" />

#### [1] ACKMAN Profile Asset Selector.
- Supports character attributes such as body type, hairstyle, clothing, skin condition, and facial expressions.
  > Includes asset editing features; you can select one asset per category.
- Supports node On/Off toggle buttons.
#### [2] ACKMAN Pose Asset Selector.
- Supports setting character poses for individual characters or couples.
  > Includes asset editing features; one asset can be selected per category.
- Supports node On/Off toggle buttons.
#### [3] ACKMAN Scene & Light Selector.
- Supports settings for backgrounds, lighting, and other effects.
  > Includes asset editing functionality; you can select one asset per category.
- Supports node On/Off toggle buttons.

## ACKMAN Text Box.
### Key Features
<img width="758" height="720" alt="text_box" src="https://github.com/user-attachments/assets/608883e4-3426-49a2-915f-70fb05755588" />

- Combines prompts written in 5 different sections into a single prompt (choose between character-focused or atmosphere-focused)
  > You can apply specific weights by selecting a shot type (general, close-up, full-body, foreground)

## ACKMAN Translate Text Node.
### Key Features
<img width="786" height="720" alt="translate" src="https://github.com/user-attachments/assets/aafa3fa5-125d-419d-9285-e762bd7ab1fa" />

- Translates text entered in the input field into a specified language => Supported translation services: DeepL API / Local host (Ollama, llama.cpp)
- When using a local host-based translator, multiple system prompts can be registered and optionally fed into the LLM 
  >This enables tasks beyond simple translation, such as generating image prompts)
- For sentences containing a mix of languages (where at least one matches the target language), the system identifies only the portions requiring translation and passes them to the translation engine, thereby increasing translation speed and reducing the burden of translation credits.
- Provides a feature to selectively reuse sentence translations. 
  > If the same translation request is received for a sentence that has already been processed, the cached translation result is retrieved instead of reprocessing it, resulting in a much faster response time.

## ACKMAN Monitoring Node.
### Key Features
<img width="3605" height="2030" alt="monitoring node" src="https://github.com/user-attachments/assets/c604dff0-de8c-477d-835d-c6530f736ffa" />

- Designed for monitoring the outputs of other nodes or for branching logic. (Serves a similar purpose to existing "preview anything" nodes, but supports string output only.)
- Feature 1) Accepts up to 3 inputs and outputs the value from the specific input node selected via a toggle switch. (Includes switching functionality.)
- Feature 2) Disables ComfyUI cache reuse, forcing a re-evaluation of the input values ​​to ensure that no output data is missed or overlooked.
- 
## Why I Made It

These nodes were created because adjusting the composition during the image generation process with ComfyUI was very cumbersome, and setting up the characters and backgrounds each time was inconvenient—the goal was to make the process easier and more intuitive. Since my laptop isn’t very powerful, this is the first node I developed specifically for Krea2. I made it compatible with ZTB, Qwen Image, and Flux as well, but since it’s my first attempt, it doesn’t look very polished.

## License

ACKMAN-owned nodes, documentation, examples, workflows, and assets within projects are distributed under the GNU GPL v3.0 (`GPL-3.0-only`). In accordance with the [GPL-3.0 terms](../LICENSE), you may use, study, modify, and redistribute them, and commercial use is also permitted. When distributing modified versions, you must comply with the GPL-3.0 and retain the required license and copyright notices.

External models, checkpoints, LoRA, libraries, tools, and services are subject to their respective licenses and terms of use. Please review these terms before using any specific model or asset, or before sharing or selling the results of such use.

## Links

- YouTube: https://www.youtube.com/@heres_ackman
- GitHub: https://github.com/adamas202306/ACKMANIA/
- Blog: https://ackman.tistory.com/
