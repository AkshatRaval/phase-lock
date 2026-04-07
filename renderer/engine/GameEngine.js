import * as THREE from 'three'

export class GameEngine {
    constructor(container) {
        this.container = container

        this.move = {
            forward: false,
            backward: false,
            left: false,
            right: false,
        }
        this.velocity = new THREE.Vector3()
        this.speed = 0.05
        this.yaw = 0
        this.pitch = 0

        this.mouseSensitivity = 0.0009
        this.acceleration = 0.01
        this.friction = 0.5
        this.acceleration = 0.02
        this.friction = 0.85
        this.playerHeight = 2
        this.verticalVelocity = 0
        this.gravity = -0.01
        this.worldSize = 50

        this.collidableObjects = []
        this.playerBox = new THREE.Box3()
        this.playerSize = new THREE.Vector3(1.2, 2, 1.2)

        this.jumpForce = 0.25
        this.isGrounded = false

        this.raycaster = new THREE.Raycaster()
        this.interactDistance = 4
        this.interactableObjects = []
        this.currentInteractable = null
        this.heldObject = null
        this.holdDistance = 2

        this.initScene()
        this.initCamera()
        this.initRenderer()
        this.initWorld()
        this.initLights()
        this.initControls()

        this.loop()
    }

    initScene() {
        this.scene = new THREE.Scene()
        this.scene.background = new THREE.Color(0x000000)
        this.scene.fog = new THREE.Fog(0x0a0a0a, 5, 10)
    }

    initRenderer() {
        this.renderer = new THREE.WebGLRenderer({ antialias: true })
        this.renderer.setSize(window.innerWidth, window.innerHeight)
        this.renderer.shadowMap.enabled = true
        this.container.appendChild(this.renderer.domElement)
    }

    initCamera() {
        this.camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        )
        this.camera.position.set(0, 2, 5)
    }

    initWorld() {
        const groundGeo = new THREE.PlaneGeometry(100, 100)
        const groundMat = new THREE.MeshStandardMaterial({
            color: 0x111111
        })
        const ground = new THREE.Mesh(groundGeo, groundMat)
        ground.rotation.x = -Math.PI / 2
        ground.receiveShadow = true

        this.scene.add(ground)

        const cubeGeo = new THREE.BoxGeometry(2, 2, 2)
        const cubeMat = new THREE.MeshStandardMaterial({
            color: 0xfafafa
        })
        const cube = new THREE.Mesh(cubeGeo, cubeMat)
        cube.position.set(0, 2, -10)
        cube.receiveShadow = true
        this.scene.add(cube)
        this.collidableObjects.push(cube)
        this.interactableObjects.push(cube)
        cube.userData.verticalVelocity = 0
        cube.userData.gravity = -0.01
        cube.userData.isGrounded = false
    }

    initLights() {
        const ambient = new THREE.AmbientLight(0xf1f1f1, 0.2)
        this.scene.add(ambient)

        const light = new THREE.DirectionalLight(0xffffff, 0.5)
        light.position.set(5, 10, 5)
        light.castShadow = true
        this.scene.add(light)
    }

    initControls() {
        document.addEventListener('keydown', (e) => {
            if (e.code === 'KeyW') this.move.forward = true
            if (e.code === 'KeyS') this.move.backward = true
            if (e.code === 'KeyA') this.move.left = true
            if (e.code === 'KeyD') this.move.right = true
            if (e.code === 'KeyE' && this.currentInteractable) this.handleInteraction(this.currentInteractable);
            if (e.code === "Space" && this.isGrounded) {
                this.verticalVelocity = this.jumpForce
                this.isGrounded = false
            }
        })
        document.addEventListener('keyup', (e) => {
            if (e.code === 'KeyW') this.move.forward = false
            if (e.code === 'KeyS') this.move.backward = false
            if (e.code === 'KeyA') this.move.left = false
            if (e.code === 'KeyD') this.move.right = false
        })

        document.addEventListener('mousemove', (e) => {
            if (!document.pointerLockElement) return
            this.yaw -= e.movementX * this.mouseSensitivity
            this.pitch -= e.movementY * this.mouseSensitivity

            this.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.pitch))
        })

        document.addEventListener("click", () => {
            this.renderer.domElement.requestPointerLock()
        })
    }

    updatePlayer() {
        const direction = new THREE.Vector3()
        if (this.move.forward) direction.z -= 1
        if (this.move.backward) direction.z += 1
        if (this.move.left) direction.x -= 1
        if (this.move.right) direction.x += 1



        direction.normalize()
        const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))
        const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward)

        const oldPosition = this.camera.position.clone()

        const moveX = right.clone().multiplyScalar(direction.x * this.speed)
        const moveZ = forward.clone().multiplyScalar(direction.z * this.speed)
        this.camera.position.add(moveX)
        this.camera.position.add(moveZ)
        const playerCenter = this.camera.position.clone()
        playerCenter.y -= this.playerSize.y / 2

        this.playerBox.setFromCenterAndSize(
            playerCenter,
            this.playerSize
        )

        this.camera.rotation.order = 'YXZ'
        this.camera.rotation.y = this.yaw
        this.camera.rotation.x = this.pitch
        this.camera.position.x = Math.max(-this.worldSize, Math.min(this.worldSize, this.camera.position.x))
        this.camera.position.z = Math.max(-this.worldSize, Math.min(this.worldSize, this.camera.position.z))

        this.collidableObjects.forEach((object) => {
            const objectBox = new THREE.Box3().setFromObject(object)
            if (this.playerBox.intersectsBox(objectBox)) {
                const movement = new THREE.Vector3(
                    this.camera.position.x - oldPosition.x,
                    0,
                    this.camera.position.z - oldPosition.z,
                )
                const center = new THREE.Vector3()
                objectBox.getCenter(center)
                const normal = new THREE.Vector3().subVectors(this.camera.position, center).setY(0).normalize()
                const dot = movement.dot(normal)

                const slide = movement.clone().sub(normal.multiplyScalar(dot))
                slide.clampLength(0, this.speed)
                this.camera.position.x = oldPosition.x + slide.x
                this.camera.position.z = oldPosition.z + slide.z
            }
        })

    }


    updateObjectPhysics() {
        for (let object of this.interactableObjects) {
            if (object === this.heldObject) continue
            object.userData.verticalVelocity += object.userData.gravity
            object.position.y += object.userData.verticalVelocity
            if (object.position.y <= 1) {
                object.position.y = 1
                object.userData.verticalVelocity = 0
                object.userData.isGrounded = true
            }
        }
    }


    updatePhysics() {

        this.isGrounded = false
        this.verticalVelocity += this.gravity
        this.camera.position.y += this.verticalVelocity

        let onObject = false

        const playerBottom = this.camera.position.y - this.playerSize.y / 2

        for (let object of this.collidableObjects) {

            const box = new THREE.Box3().setFromObject(object)
            const objectTop = box.max.y

            const horizontalOverlap =
                this.camera.position.x > box.min.x &&
                this.camera.position.x < box.max.x &&
                this.camera.position.z > box.min.z &&
                this.camera.position.z < box.max.z

            const touchingTop =
                playerBottom <= objectTop &&
                this.verticalVelocity <= 0

            if (horizontalOverlap && touchingTop) {

                const targetY = objectTop + this.playerSize.y / 2

                if (this.camera.position.y < targetY) {
                    this.camera.position.y = targetY
                }

                this.verticalVelocity = 0
                this.isGrounded = true
                onObject = true
            }
        }

        if (!onObject && this.camera.position.y <= this.playerHeight) {
            this.camera.position.y = this.playerHeight
            this.verticalVelocity = 0
            this.isGrounded = true
        }
    }
    handleInteraction(object) {
        if (!this.heldObject) {
            this.heldObject = object
        } else {
            this.heldObject = null
        }
    }
    updateInteractions() {
        this.raycaster.setFromCamera(
            new THREE.Vector2(0, 0),
            this.camera
        )
        const hits = this.raycaster.intersectObjects(
            this.interactableObjects
        )
        if (hits.length > 0 && hits[0].distance < this.interactDistance) {
            this.currentInteractable = hits[0].object
        } else {
            this.currentInteractable = null
        }
    }
    updateHeldObject() {
        if (!this.heldObject) return
        const forward = new THREE.Vector3()
        this.camera.getWorldDirection(forward)
        const targetPosition = this.camera.position.clone().add(forward.multiplyScalar(this.holdDistance))
        this.heldObject.position.lerp(targetPosition, 0.2)
    }

    loop() {
        requestAnimationFrame(() => this.loop())
        this.updatePlayer()
        this.updatePhysics()
        this.updateInteractions()
        this.updateHeldObject()
        this.updateObjectPhysics()
        this.renderer.render(this.scene, this.camera)
    }

}